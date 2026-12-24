import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AlertTriangle, BellRing, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { Language, PartnerAlertRecord } from '../types';
import { OperationType, db, handleFirestoreError } from '../firebase';

interface PartnerAlertBannerProps {
  lang: Language;
  alerts: PartnerAlertRecord[];
}

export const PartnerAlertBanner: React.FC<PartnerAlertBannerProps> = ({ lang, alerts }) => {
  const isAr = lang === 'ar';
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);

  const unreadAlerts = alerts
    .filter((a) => !a.acknowledged)
    .sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
      return bSec - aSec;
    });

  if (unreadAlerts.length === 0) return null;

  const handleAcknowledge = async (alertId: string) => {
    setAckBusyId(alertId);
    try {
      await updateDoc(doc(db, 'partnerAlerts', alertId), {
        acknowledged: true,
        acknowledgedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `partnerAlerts/${alertId}`);
    } finally {
      setAckBusyId(null);
    }
  };

  return (
    <div className="space-y-0" role="alert" aria-live="assertive">
      {unreadAlerts.map((alert) => {
        const isUrgent = alert.severity === 'urgent';
        const isWarning = alert.severity === 'warning';
        const wrapClass = isUrgent
          ? 'bg-rose-600 text-white border-b-2 border-rose-800'
          : isWarning
            ? 'bg-amber-500 text-[#052E1C] border-b-2 border-amber-700'
            : 'bg-sky-600 text-white border-b-2 border-sky-800';
        const btnClass = isUrgent
          ? 'bg-white text-rose-800 hover:bg-rose-50'
          : isWarning
            ? 'bg-[#052E1C] text-white hover:bg-[#08442a]'
            : 'bg-white text-sky-900 hover:bg-sky-50';
        const badgeLabel = isUrgent
          ? isAr
            ? 'تنبيه عاجل من الإدارة'
            : 'Urgent Admin Alert'
          : isWarning
            ? isAr
              ? 'تنبيه التزام من الإدارة'
              : 'Admin Compliance Warning'
            : isAr
              ? 'تنويه رسمي من الإدارة'
              : 'Official Admin Notice';

        const Icon = isUrgent ? AlertTriangle : isWarning ? BellRing : Info;
        const busy = ackBusyId === alert.id;

        return (
          <div key={alert.id} className={wrapClass}>
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Icon className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold">{badgeLabel}</div>
                  <p className="text-xs sm:text-sm font-semibold leading-relaxed">
                    {alert.message}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAcknowledge(alert.id)}
                className={`shrink-0 h-9 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-60 ${btnClass}`}
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isAr ? 'تأكيد الاطلاع' : 'Acknowledge'}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
