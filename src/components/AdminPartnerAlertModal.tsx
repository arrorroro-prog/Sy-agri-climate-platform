import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import {
  Language,
  PartnerAlertRecord,
  PartnerAlertSeverity,
  PartnerEfficiencyRating,
  RegistrationRecord,
} from '../types';
import { getGovernorateById } from '../data/syriaData';
import { OperationType, auth, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface AdminPartnerAlertModalProps {
  lang: Language;
  registration: RegistrationRecord;
  efficiencyRating?: PartnerEfficiencyRating;
  existingAlerts: PartnerAlertRecord[];
  onClose: () => void;
  onSent: (msg: string) => void;
}

function getRatingLabel(rating: PartnerEfficiencyRating | undefined, isAr: boolean): string | null {
  switch (rating) {
    case 'elite':
      return isAr ? 'نخبة' : 'Elite';
    case 'compliant':
      return isAr ? 'ملتزم' : 'Compliant';
    case 'watchlist':
      return isAr ? 'تحت المراقبة' : 'Under Watch';
    default:
      return null;
  }
}

function getTimestampLabel(ts: unknown, isAr: boolean): string {
  if (!ts) return isAr ? 'الآن' : 'Just now';
  try {
    let date: Date | null = null;
    if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
      date = (ts as { toDate: () => Date }).toDate();
    } else if (typeof (ts as { seconds?: number }).seconds === 'number') {
      date = new Date((ts as { seconds: number }).seconds * 1000);
    }
    if (!date || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(isAr ? 'ar-SY' : 'en-GB', {
      timeZone: 'Asia/Damascus',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}

export const AdminPartnerAlertModal: React.FC<AdminPartnerAlertModalProps> = ({
  lang,
  registration,
  efficiencyRating,
  existingAlerts,
  onClose,
  onSent,
}) => {
  const isAr = lang === 'ar';
  const gov = getGovernorateById(registration.governorateId);
  const govName = isAr ? gov.nameAr : gov.nameEn;

  const [severity, setSeverity] = useState<PartnerAlertSeverity>(
    efficiencyRating === 'watchlist' ? 'warning' : 'info'
  );
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sending, onClose]);

  const presets = useMemo(
    () =>
      isAr
        ? [
            {
              label: 'تأخير في الرد / التوريد',
              severity: 'warning' as PartnerAlertSeverity,
              text: 'نلفت عنايتكم إلى تسجيل تأخر في الرد على طلبات التوريد والتنسيق عبر المنصة. يرجى الالتزام بسرعة الاستجابة خلال 24 ساعة للحفاظ على أولوية الظهور واعتمادكم.',
            },
            {
              label: 'مراجعة الجودة والمطابقة',
              severity: 'urgent' as PartnerAlertSeverity,
              text: 'يرجى التواصل مع إدارة منصة ELSO لمراجعة معايير جودة التوريد والمطابقة في آخر طلب. استمرار انخفاض الكفاءة قد يؤدي لنقل الحساب مؤقتاً إلى قائمة الانتظار.',
            },
            {
              label: 'تنويه وتحديث بيانات',
              severity: 'info' as PartnerAlertSeverity,
              text: 'يرجى تحديث بيانات التوفر والأسعار والقدرة التوريدية لدى إدارة المنصة لضمان استمرار توجيه طلبات المشترين إليكم.',
            },
          ]
        : [
            {
              label: 'Response Delay Notice',
              severity: 'warning' as PartnerAlertSeverity,
              text: 'We noticed a delay in responding to supply coordination requests. Please respond within 24 hours to maintain your active partner priority.',
            },
            {
              label: 'Quality Review Required',
              severity: 'urgent' as PartnerAlertSeverity,
              text: 'Please contact ELSO Admin to review quality compliance for your recent order. Continued low performance may move the account back to the waiting list.',
            },
            {
              label: 'Profile Update Reminder',
              severity: 'info' as PartnerAlertSeverity,
              text: 'Please update your availability and supply capacity with ELSO Admin to keep receiving buyer orders.',
            },
          ],
    [isAr]
  );

  const partnerAlertsSorted = useMemo(() => {
    return [...existingAlerts]
      .filter((a) => a.registrationId === registration.id)
      .sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      })
      .slice(0, 5);
  }, [existingAlerts, registration.id]);

  const effectiveWaBody = useMemo(() => {
    const body = message.trim() || presets[0].text;
    const codeLine = registration.partnerCode ? ` (${registration.partnerCode})` : '';
    if (isAr) {
      return [
        `تحية طيبة،`,
        `إشعار رسمي من إدارة منصة ELSO الزراعية:`,
        `السادة / ${registration.fullName}${codeLine} — محافظة ${govName}.`,
        ``,
        body,
        ``,
        `يرجى تأكيد الاطلاع والتواصل معنا عند الاستلام.`,
        `إدارة منظومة ELSO`,
      ].join('\n');
    }
    return [
      `Official Notice — ELSO Agricultural Platform`,
      `Partner: ${registration.fullName}${codeLine} — ${govName} Governorate.`,
      ``,
      body,
      ``,
      `Please acknowledge receipt and contact us if you have any questions.`,
      `ELSO Management`,
    ].join('\n');
  }, [isAr, message, presets, registration.fullName, registration.partnerCode, govName]);

  const waUrl = buildWhatsAppUrl(registration.phone, effectiveWaBody);
  const ratingLabel = getRatingLabel(efficiencyRating, isAr);

  const handleSendInAppAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanMessage = sanitizeText(message, 600);
    if (cleanMessage.length < 4) {
      setErrorMsg(
        isAr
          ? 'يرجى كتابة نص رسالة التنبيه (4 أحرف على الأقل).'
          : 'Please enter an alert message (at least 4 characters).'
      );
      return;
    }

    const adminUid = auth.currentUser?.uid;
    if (!adminUid) {
      setErrorMsg(isAr ? 'جلسة الإدارة غير نشطة.' : 'Admin session is not active.');
      return;
    }

    setSending(true);
    try {
      await addDoc(collection(db, 'partnerAlerts'), {
        registrationId: registration.id,
        recipientUid: registration.ownerUid,
        partnerName: sanitizeText(registration.fullName, 120),
        governorateId: registration.governorateId,
        severity,
        message: cleanMessage,
        acknowledged: false,
        createdByUid: adminUid,
        createdAt: serverTimestamp(),
      });
      onSent(
        isAr
          ? `تم إرسال التنبيه داخل حساب الشريك «${registration.fullName}» بنجاح.`
          : `Sent in-app alert to ${registration.fullName}.`
      );
      onClose();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'partnerAlerts');
      setErrorMsg(
        isAr
          ? 'تعذر إرسال التنبيه حالياً. يرجى المحاولة مرة أخرى.'
          : 'Failed to send alert. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-alert-modal-title"
      onClick={() => !sending && onClose()}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#052E1C] border border-amber-400/40 text-white shadow-2xl p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-3.5">
          <div className="space-y-1">
            <h3
              id="partner-alert-modal-title"
              className="text-base sm:text-lg font-extrabold text-white flex items-center gap-2"
            >
              <BellRing className="w-5 h-5 text-amber-300 shrink-0" />
              <span>{isAr ? 'إرسال تنبيه رسمي للشريك' : 'Send Official Partner Alert'}</span>
            </h3>
            <p className="text-xs text-emerald-100/80 flex flex-wrap items-center gap-2">
              <span className="font-bold text-white">{registration.fullName}</span>
              <span>· {govName}</span>
              {registration.partnerCode && (
                <span
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-mono-tabular text-[10px] font-bold"
                >
                  {registration.partnerCode}
                </span>
              )}
              {ratingLabel && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${
                    efficiencyRating === 'elite'
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : efficiencyRating === 'compliant'
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'bg-rose-500/25 border-rose-400/60 text-rose-100'
                  }`}
                >
                  {isAr ? `تقييم سري: ${ratingLabel}` : `Secret Rating: ${ratingLabel}`}
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSendInAppAlert} className="space-y-4">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-emerald-200">
              {isAr ? 'قوالب تنبيه رسمية سريعة:' : 'Quick Official Templates:'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setMessage(preset.text);
                    setSeverity(preset.severity);
                    setErrorMsg('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-emerald-100 cursor-pointer transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Severity Selector */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-emerald-200">
              {isAr ? 'مستوى التنبيه:' : 'Alert Severity:'}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'info' as PartnerAlertSeverity,
                    ar: 'تنويه إداري',
                    en: 'Info Notice',
                    activeClass: 'bg-sky-500/25 border-sky-400 text-sky-100',
                  },
                  {
                    id: 'warning' as PartnerAlertSeverity,
                    ar: 'تحذير التزام',
                    en: 'Warning',
                    activeClass: 'bg-amber-500/25 border-amber-400 text-amber-100',
                  },
                  {
                    id: 'urgent' as PartnerAlertSeverity,
                    ar: 'تنبيه عاجل',
                    en: 'Urgent',
                    activeClass: 'bg-rose-500/30 border-rose-400 text-rose-100',
                  },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSeverity(opt.id)}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    severity === opt.id
                      ? opt.activeClass
                      : 'bg-[#042316] border-white/15 text-white/70 hover:text-white'
                  }`}
                >
                  {isAr ? opt.ar : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Alert Message */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-white">
              {isAr
                ? 'نص رسالة التنبيه (تظهر في شريط بارز داخل حساب الشريك عند دخوله المنصة) *'
                : 'Alert Message (Shown as a prominent banner inside the partner account) *'}
            </label>
            <textarea
              rows={4}
              maxLength={600}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder={
                isAr
                  ? 'اكتب رسالة التنبيه الرسمية للشريك...'
                  : 'Write the official alert message for the partner...'
              }
              className="w-full rounded-xl bg-[#042316] border border-white/20 p-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber-400"
            />
            <div className="flex justify-between text-[10px] text-white/55 font-mono-tabular">
              <span>
                {isAr
                  ? 'لا يتضمن هذا التنبيه تقييمك السري أبداً.'
                  : 'Your confidential efficiency rating is never exposed in this alert.'}
              </span>
              <span>{message.length}/600</span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-xs font-bold text-rose-100 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Actions: In-App Send + Official WhatsApp Template Link */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/15">
            <button
              type="submit"
              disabled={sending}
              className="flex-1 min-w-[180px] h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Send className="w-4 h-4 shrink-0" />
              )}
              <span>
                {sending
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Sending...'
                  : isAr
                    ? 'إرسال تنبيه داخل الحساب'
                    : 'Send In-App Alert'}
              </span>
            </button>

            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[180px] h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>
                  {isAr ? 'فتح واتساب برسالة رسمية' : 'Open WhatsApp Official Notice'}
                </span>
              </a>
            ) : (
              <span className="text-[11px] text-amber-200/80">
                {isAr
                  ? 'رقم هاتف الشريك غير صالح لرابط واتساب.'
                  : 'Partner phone is invalid for WhatsApp link.'}
              </span>
            )}
          </div>
        </form>

        {/* Recent Alert History for this Partner */}
        {partnerAlertsSorted.length > 0 && (
          <div className="pt-3 border-t border-white/15 space-y-2">
            <h4 className="text-xs font-extrabold text-emerald-200">
              {isAr ? 'آخر التنبيهات المرسلة لهذا الشريك:' : 'Recent Alerts Sent:'}
            </h4>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {partnerAlertsSorted.map((alert) => (
                <div
                  key={alert.id}
                  className="p-2.5 rounded-xl bg-[#042316]/90 border border-white/10 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono-tabular text-white/60">
                      {getTimestampLabel(alert.createdAt, isAr)}
                    </span>
                    {alert.acknowledged ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        {isAr ? 'تم تأكيد الاطلاع' : 'Acknowledged'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                        <Clock className="w-3 h-3 shrink-0" />
                        {isAr ? 'بانتظار الاطلاع' : 'Awaiting Ack'}
                      </span>
                    )}
                  </div>
                  <p className="text-white/90 leading-relaxed">{alert.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
