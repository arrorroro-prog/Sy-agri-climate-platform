import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, MessageSquareHeart, Send, Star } from 'lucide-react';
import { GovernorateInfo, Language } from '../types';
import { OperationType, SAFE_ID_REGEX, db, handleFirestoreError, sanitizeText } from '../firebase';

interface FarmerFeedbackCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  firestoreOnline: boolean | null;
}

const FEEDBACK_SUBMITTED_KEY = 'syria_agri_feedback_submitted';
const FEEDBACK_RATING_KEY = 'syria_agri_feedback_rating';
const FEEDBACK_NOTE_KEY = 'syria_agri_feedback_note';
const VISITOR_SESSION_KEY = 'syria_agri_visitor_session_id';

function getSessionIdForFeedback(): string | null {
  try {
    const existingId = sessionStorage.getItem(VISITOR_SESSION_KEY);
    if (
      existingId &&
      SAFE_ID_REGEX.test(existingId) &&
      existingId.length >= 12 &&
      existingId.length <= 128
    ) {
      return existingId;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    const freshId = `vs_${Date.now().toString(36)}_${randomPart.slice(0, 16)}`;
    sessionStorage.setItem(VISITOR_SESSION_KEY, freshId);
    return freshId;
  } catch {
    return null;
  }
}

export const FarmerFeedbackCard: React.FC<FarmerFeedbackCardProps> = ({
  lang,
  selectedGov,
  firestoreOnline,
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

  useEffect(() => {
    try {
      if (sessionStorage.getItem(FEEDBACK_SUBMITTED_KEY) === '1') {
        setSubmitted(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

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

    const sid = getSessionIdForFeedback();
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

      try {
        sessionStorage.setItem(FEEDBACK_SUBMITTED_KEY, '1');
        sessionStorage.setItem(FEEDBACK_RATING_KEY, String(rating));
        sessionStorage.setItem(FEEDBACK_NOTE_KEY, cleanNote);
      } catch {
        // Ignore storage errors
      }
      setNote(cleanNote);
      setSubmitted(true);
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
    </section>
  );
};
