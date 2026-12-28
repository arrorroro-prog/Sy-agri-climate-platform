import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquareHeart,
  Send,
  Star,
} from 'lucide-react';
import { GovernorateInfo, Language, VisitorFeedbackRecord } from '../types';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';
import { getGovernorateById } from '../data/syriaData';
import { getOrCreateVisitorSessionId } from '../utils/visitorAnalytics';

interface FarmerFeedbackCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  firestoreOnline: boolean | null;
  onFeedbackSubmitted?: () => void;
}

const FEEDBACK_SUBMITTED_KEY = 'syria_agri_feedback_submitted';
const FEEDBACK_RATING_KEY = 'syria_agri_feedback_rating';
const FEEDBACK_NOTE_KEY = 'syria_agri_feedback_note';
const PUBLIC_FEEDBACK_LIMIT = 50;

function getTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'object') {
    const obj = val as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

function formatDamascusDateTime(val: unknown, isAr: boolean): string {
  const ms = getTimestampMs(val);
  if (!ms) return isAr ? 'الآن' : 'Just now';
  return new Intl.DateTimeFormat(isAr ? 'ar-SY-u-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Damascus',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ms));
}

export const FarmerFeedbackCard: React.FC<FarmerFeedbackCardProps> = ({
  lang,
  selectedGov,
  firestoreOnline,
  onFeedbackSubmitted,
}) => {
  const isAr = lang === 'ar';

  const [submitted, setSubmitted] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(FEEDBACK_SUBMITTED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [rating, setRating] = useState<number>(() => {
    try {
      const saved = Number(sessionStorage.getItem(FEEDBACK_RATING_KEY) || '0');
      return saved >= 1 && saved <= 5 ? saved : 0;
    } catch {
      return 0;
    }
  });

  const [hoverRating, setHoverRating] = useState<number>(0);
  const [note, setNote] = useState<string>(() => {
    try {
      return sessionStorage.getItem(FEEDBACK_NOTE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [publicFeedback, setPublicFeedback] = useState<VisitorFeedbackRecord[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState<boolean>(true);
  const [feedbackLoadError, setFeedbackLoadError] = useState<boolean>(false);
  const [optimisticItem, setOptimisticItem] = useState<VisitorFeedbackRecord | null>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(FEEDBACK_SUBMITTED_KEY) === '1') {
        setSubmitted(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Subscribe to public non-PII visitorFeedback ratings so all visitors see live transparency
  useEffect(() => {
    if (firestoreOnline === false) {
      setFeedbackLoading(false);
      return;
    }

    setFeedbackLoading(true);
    setFeedbackLoadError(false);

    const feedbackQuery = query(
      collection(db, 'visitorFeedback'),
      orderBy('createdAt', 'desc'),
      limit(PUBLIC_FEEDBACK_LIMIT)
    );

    const unsubscribe = onSnapshot(
      feedbackQuery,
      (snapshot) => {
        const items: VisitorFeedbackRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawRating = Number(data.rating);
          const safeRating =
            Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
              ? Math.round(rawRating)
              : 0;
          return {
            id: d.id,
            sessionId: typeof data.sessionId === 'string' ? data.sessionId : d.id,
            rating: safeRating,
            note: typeof data.note === 'string' ? data.note : '',
            governorateId:
              typeof data.governorateId === 'string' ? data.governorateId : 'latakia',
            createdAt: data.createdAt,
          };
        });
        setPublicFeedback(items);
        setFeedbackLoading(false);
        setFeedbackLoadError(false);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'visitorFeedback');
        } catch {
          // Keep public ratings list non-fatal
        }
        setFeedbackLoading(false);
        setFeedbackLoadError(true);
      }
    );

    return () => unsubscribe();
  }, [firestoreOnline]);

  // Merge optimistic item at top until Firestore snapshot returns the saved document
  const displayFeedback = useMemo(() => {
    const validRemote = publicFeedback.filter((fb) => fb.rating >= 1 && fb.rating <= 5);
    if (!optimisticItem) return validRemote;
    const alreadySynced = validRemote.some(
      (fb) => fb.id === optimisticItem.id || fb.sessionId === optimisticItem.sessionId
    );
    return alreadySynced ? validRemote : [optimisticItem, ...validRemote];
  }, [publicFeedback, optimisticItem]);

  const totalCount = displayFeedback.length;
  const averageRating = useMemo(() => {
    if (totalCount === 0) return 0;
    const sum = displayFeedback.reduce((acc, fb) => acc + fb.rating, 0);
    return sum / totalCount;
  }, [displayFeedback, totalCount]);

  const activeStars = hoverRating || rating;

  const ratingLabel = (stars: number) => {
    if (stars <= 0) return isAr ? 'اختر من 1 إلى 5 نجوم' : 'Select 1 to 5 stars';
    const labelsAr = ['', 'ضعيف', 'مقبول', 'جيد', 'ممتاز', 'ممتاز جداً'];
    const labelsEn = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];
    return isAr ? labelsAr[stars] : labelsEn[stars];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitted || submitting) return;

    if (rating < 1 || rating > 5) {
      setErrorMsg(
        isAr ? 'يرجى اختيار عدد النجوم من 1 إلى 5 قبل الإرسال.' : 'Please select 1 to 5 stars first.'
      );
      return;
    }

    if (firestoreOnline === false) {
      setErrorMsg(
        isAr
          ? 'الاتصال بالخادم غير متاح حالياً، يرجى المحاولة بعد قليل.'
          : 'Cloud connection is currently offline. Please try again shortly.'
      );
      return;
    }

    const sid = getOrCreateVisitorSessionId();
    if (!sid) {
      setErrorMsg(
        isAr ? 'تعذّر تهيئة معرف الجلسة.' : 'Unable to initialize visitor session.'
      );
      return;
    }

    setErrorMsg('');
    setSubmitting(true);

    const cleanNote = sanitizeText(note, 400);

    try {
      await setDoc(doc(db, 'visitorFeedback', sid), {
        sessionId: sid,
        rating,
        note: cleanNote,
        governorateId: selectedGov.id,
        createdAt: serverTimestamp(),
      });

      setOptimisticItem({
        id: sid,
        sessionId: sid,
        rating,
        note: cleanNote,
        governorateId: selectedGov.id,
        createdAt: Date.now(),
      });

      try {
        sessionStorage.setItem(FEEDBACK_SUBMITTED_KEY, '1');
        sessionStorage.setItem(FEEDBACK_RATING_KEY, String(rating));
        sessionStorage.setItem(FEEDBACK_NOTE_KEY, cleanNote);
      } catch {
        // Ignore storage errors
      }
      setNote(cleanNote);
      setSubmitted(true);
      onFeedbackSubmitted?.();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `visitorFeedback/${sid}`);
      } catch {
        // Keep feedback widget non-fatal
      }
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'permission-denied') {
        try {
          sessionStorage.setItem(FEEDBACK_SUBMITTED_KEY, '1');
          sessionStorage.setItem(FEEDBACK_RATING_KEY, String(rating));
        } catch {
          // Ignore storage errors
        }
        setSubmitted(true);
      } else {
        setErrorMsg(
          isAr
            ? 'تعذّر إرسال التقييم حالياً، يرجى المحاولة مرة أخرى.'
            : 'Could not submit your rating right now. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const publicRatingsSection = (
    <div className="mt-4 pt-4 border-t border-[#052E1C]/10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex items-center gap-2">
          <h4 className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
            {isAr ? 'تقييمات الزوار والمزارعين' : 'Visitor & Farmer Ratings'}
          </h4>
          {totalCount > 0 && (
            <span className="text-[11px] font-bold text-[#052E1C]/65 bg-[#FBF9F5] border border-[#052E1C]/12 rounded-lg px-2 py-0.5 font-mono-tabular">
              {isAr
                ? `${totalCount} ${totalCount === 1 ? 'تقييم' : totalCount === 2 ? 'تقييمان' : totalCount <= 10 ? 'تقييمات' : 'تقييم'}`
                : `${totalCount} ${totalCount === 1 ? 'rating' : 'ratings'}`}
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-2 self-start sm:self-center px-3 py-1.5 rounded-xl bg-amber-50/80 border border-amber-500/25">
          <div className="inline-flex items-center gap-0.5" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-3.5 h-3.5 ${
                  totalCount > 0 && star <= Math.round(averageRating)
                    ? 'text-amber-500 fill-amber-400'
                    : 'text-[#052E1C]/20'
                }`}
              />
            ))}
          </div>
          <span className="text-xs sm:text-sm font-extrabold font-mono-tabular text-[#052E1C]">
            {totalCount > 0 ? `${averageRating.toFixed(1)} / 5` : '— / 5'}
          </span>
        </div>
      </div>

      {feedbackLoading ? (
        <div className="py-4 text-center text-xs text-[#052E1C]/55">
          {isAr ? 'جاري تحميل التقييمات...' : 'Loading visitor ratings...'}
        </div>
      ) : feedbackLoadError ? (
        <div className="py-3 px-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/65 text-center">
          {isAr
            ? 'تعذّر تحميل قائمة التقييمات حالياً.'
            : 'Unable to load public ratings right now.'}
        </div>
      ) : displayFeedback.length === 0 ? (
        <div className="py-3 px-3 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/65 text-center">
          {isAr
            ? 'كن أول من يضيف تقييمه للمنصة اليوم.'
            : 'Be the first to share a rating today.'}
        </div>
      ) : (
        <ul
          className="space-y-2 max-h-72 overflow-y-auto pe-1"
          aria-label={isAr ? 'آخر التقييمات الواردة' : 'Latest visitor ratings'}
        >
          {displayFeedback.map((fb) => {
            const gov = getGovernorateById(fb.governorateId);
            const trimmedNote = fb.note.trim();
            return (
              <li
                key={fb.id}
                className="rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center gap-0.5"
                      aria-label={
                        isAr ? `${fb.rating} من 5 نجوم` : `${fb.rating} out of 5 stars`
                      }
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= fb.rating
                              ? 'text-amber-500 fill-amber-400'
                              : 'text-[#052E1C]/20'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-600/20 rounded-md px-1.5 py-0.5">
                      <MapPin className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                      {isAr ? gov.nameAr : gov.nameEn}
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] text-[#052E1C]/55 font-mono-tabular">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {formatDamascusDateTime(fb.createdAt, isAr)}
                  </span>
                </div>

                {trimmedNote ? (
                  <p className="mt-1.5 text-xs text-[#052E1C]/85 leading-relaxed">
                    “{trimmedNote}”
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs italic text-[#052E1C]/55">
                    {isAr ? 'تقييم موثق بالنجوم' : 'Verified star rating'}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  if (submitted) {
    return (
      <section
        aria-label={isAr ? 'تقييم المنصة وصندوق ملاحظات الزوار' : 'Platform Rating & Feedback'}
        className="bg-white border border-emerald-600/25 rounded-2xl p-4 sm:p-5 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-600/20 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#052E1C]">
                {isAr
                  ? 'شكراً لمشاركتك! تم استلام تقييمك بنجاح'
                  : 'Thank you! Your feedback has been received'}
              </h3>
              <p className="text-xs text-[#052E1C]/70 mt-0.5">
                {isAr
                  ? `مساهمتك تساعدنا على تحسين التوصيات الزراعية لمحافظة ${selectedGov.nameAr}.`
                  : `Your input helps us improve agricultural guidance for ${selectedGov.nameEn}.`}
              </p>
              {note.trim() && (
                <p className="mt-2 text-xs text-[#052E1C]/80 bg-[#FBF9F5] border border-[#052E1C]/10 rounded-lg px-3 py-1.5">
                  “{note}”
                </p>
              )}
            </div>
          </div>

          <div
            className="flex items-center gap-1 self-start sm:self-center px-3 py-1.5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 shrink-0"
            aria-label={isAr ? `تقييمك: ${rating} من 5 نجوم` : `Your rating: ${rating} out of 5`}
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 ${
                  star <= rating ? 'text-amber-400 fill-amber-400' : 'text-[#052E1C]/20'
                }`}
                aria-hidden="true"
              />
            ))}
            <span className="ms-1.5 text-xs font-extrabold font-mono-tabular text-[#052E1C]">
              {rating}/5
            </span>
          </div>
        </div>

        {publicRatingsSection}
      </section>
    );
  }

  return (
    <section
      aria-label={isAr ? 'تقييم المنصة وصندوق ملاحظات الزوار' : 'Platform Rating & Feedback'}
      className="bg-white border border-[#052E1C]/12 rounded-2xl p-4 sm:p-5 shadow-xs"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/12 flex items-center justify-center shrink-0 mt-0.5">
              <MessageSquareHeart className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#052E1C]">
                {isAr
                  ? 'ما رأيك في التوصية والمنصة اليوم؟'
                  : 'How helpful was today’s guidance & platform?'}
              </h3>
              <p className="text-[11px] sm:text-xs text-[#052E1C]/65">
                {isAr
                  ? 'قيّم تجربتك بالنجوم وأضف ملاحظة أو اقتراحاً للمطور (بدون تسجيل دخول)'
                  : 'Rate with stars and add an optional note for the developer (no login needed)'}
              </p>
            </div>
          </div>

          {/* 1-5 Star Selector */}
          <div className="flex items-center gap-2 self-start sm:self-center">
            <div
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/12"
              role="group"
              aria-label={isAr ? 'تقييم بالنجوم من 1 إلى 5' : 'Star rating 1 to 5'}
              onMouseLeave={() => setHoverRating(0)}
            >
              {[1, 2, 3, 4, 5].map((star) => {
                const isActive = star <= activeStars;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      setRating(star);
                      if (errorMsg) setErrorMsg('');
                    }}
                    onMouseEnter={() => setHoverRating(star)}
                    aria-label={isAr ? `${star} من 5 نجوم` : `${star} out of 5 stars`}
                    aria-pressed={rating === star}
                    className="p-0.5 rounded-md cursor-pointer transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <Star
                      className={`w-5 h-5 transition-colors ${
                        isActive
                          ? 'text-amber-400 fill-amber-400'
                          : 'text-[#052E1C]/20 hover:text-amber-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-bold text-emerald-800 whitespace-nowrap min-w-[68px]">
              {ratingLabel(activeStars)}
            </span>
          </div>
        </div>

        {/* Optional Short Note + Submit Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={350}
            placeholder={
              isAr
                ? 'ملاحظة أو اقتراح للمطور (اختياري)...'
                : 'Optional note or suggestion for the developer...'
            }
            aria-label={
              isAr ? 'ملاحظة أو اقتراح للمطور (اختياري)' : 'Optional note or suggestion'
            }
            className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/15 text-xs sm:text-sm text-[#052E1C] placeholder:text-[#052E1C]/45 focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/20"
          />
          <button
            type="submit"
            disabled={submitting || rating < 1}
            className="min-h-[42px] px-5 py-2 rounded-xl gloss-emerald text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {submitting
                ? isAr
                  ? 'جاري الإرسال...'
                  : 'Sending...'
                : isAr
                  ? 'إرسال التقييم'
                  : 'Submit Rating'}
            </span>
          </button>
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs font-semibold text-red-700">
            {errorMsg}
          </p>
        )}
      </form>

      {publicRatingsSection}
    </section>
  );
};
