import React from 'react';
import { Check, Copy, Send, Share2 } from 'lucide-react';
import { Language } from '../types';

export interface ShareLinksBundle {
  whatsappShareUrl: string;
  telegramShareUrl: string;
  facebookShareUrl: string;
  linkedinShareUrl: string;
  xShareUrl: string;
  instagramShareUrl: string;
}

interface ShareSummaryBarProps {
  lang: Language;
  shareLinks: ShareLinksBundle;
  onShareLinkedIn: () => void;
  onShareInstagram: () => void;
  onCopyLink?: () => void;
  copiedLink?: boolean;
  variant?: 'dark' | 'light';
}

export const ShareSummaryBar: React.FC<ShareSummaryBarProps> = ({
  lang,
  shareLinks,
  onShareLinkedIn,
  onShareInstagram,
  onCopyLink,
  copiedLink = false,
  variant = 'dark',
}) => {
  const isAr = lang === 'ar';
  const isDark = variant === 'dark';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-bold ${
          isDark ? 'text-emerald-200' : 'text-[#052E1C]/85'
        }`}
      >
        <Share2
          className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}
          aria-hidden="true"
        />
        <span>{isAr ? 'مشاركة ملخص التوصية' : 'Share Summary'}</span>
      </span>

      <div className="flex flex-wrap items-center gap-2">
        {/* WhatsApp */}
        <a
          href={shareLinks.whatsappShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={isAr ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
          title={isAr ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
          className="w-9 h-9 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white flex items-center justify-center shadow-sm transition-transform hover:scale-105"
        >
          <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m5.52 14.12c-.23.65-1.35 1.24-1.88 1.31-.49.07-1.12.1-1.8-.11-.42-.13-.95-.31-1.63-.6-2.86-1.24-4.73-4.13-4.87-4.32-.14-.19-1.16-1.54-1.16-2.94 0-1.4.73-2.09.99-2.38.26-.29.57-.36.76-.36.19 0 .38 0 .54.01.18.01.41-.07.64.49.23.57.79 1.94.86 2.08.07.14.12.31.02.5-.09.19-.14.31-.28.48-.14.17-.3.37-.42.5-.14.14-.29.29-.12.58.16.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.45.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.64-.14.26.1 1.66.78 1.94.92.29.14.48.21.55.33.07.12.07.69-.16 1.34Z" />
          </svg>
        </a>

        {/* Telegram */}
        <a
          href={shareLinks.telegramShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={isAr ? 'مشاركة عبر تيليغرام' : 'Share via Telegram'}
          title={isAr ? 'مشاركة عبر تيليغرام' : 'Share via Telegram'}
          className="w-9 h-9 rounded-lg bg-[#229ED9] hover:bg-[#1b88bc] text-white flex items-center justify-center shadow-sm transition-transform hover:scale-105"
        >
          <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
        </a>

        {/* Instagram */}
        <a
          href={shareLinks.instagramShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onShareInstagram}
          aria-label={
            isAr ? 'نسخ الملخص والرابط ومشاركته على إنستغرام' : 'Copy Summary & Open Instagram'
          }
          title={
            isAr ? 'نسخ الملخص والرابط ومشاركته على إنستغرام' : 'Copy Summary & Open Instagram'
          }
          className="w-9 h-9 rounded-lg bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] hover:opacity-95 text-white flex items-center justify-center shadow-sm transition-transform hover:scale-105"
        >
          <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
          </svg>
        </a>

        {/* Facebook */}
        <a
          href={shareLinks.facebookShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={isAr ? 'مشاركة عبر فيسبوك' : 'Share via Facebook'}
          title={isAr ? 'مشاركة عبر فيسبوك' : 'Share via Facebook'}
          className="w-9 h-9 rounded-lg bg-[#1877F2] hover:bg-[#1465d1] text-white flex items-center justify-center shadow-sm transition-transform hover:scale-105"
        >
          <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
          </svg>
        </a>

        {/* LinkedIn */}
        <a
          href={shareLinks.linkedinShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onShareLinkedIn}
          aria-label={
            isAr ? 'مشاركة عبر لينكدإن (مع نسخ النص)' : 'Share via LinkedIn (Auto-copy summary)'
          }
          title={
            isAr ? 'مشاركة عبر لينكدإن (مع نسخ النص)' : 'Share via LinkedIn (Auto-copy summary)'
          }
          className="w-9 h-9 rounded-lg bg-[#0A66C2] hover:bg-[#0855a3] text-white flex items-center justify-center shadow-sm transition-transform hover:scale-105"
        >
          <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
          </svg>
        </a>

        {/* X / Twitter */}
        <a
          href={shareLinks.xShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={isAr ? 'مشاركة عبر إكس (تويتر)' : 'Share via X (Twitter)'}
          title={isAr ? 'مشاركة عبر إكس (تويتر)' : 'Share via X (Twitter)'}
          className={`w-9 h-9 rounded-lg bg-[#0F1419] hover:bg-black text-white border flex items-center justify-center shadow-sm transition-transform hover:scale-105 ${
            isDark ? 'border-white/25' : 'border-[#052E1C]/20'
          }`}
        >
          <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </a>

        {/* Copy Summary & Link */}
        {onCopyLink && (
          <button
            type="button"
            onClick={onCopyLink}
            aria-label={isAr ? 'نسخ ملخص التوصية والرابط' : 'Copy Summary & Link'}
            title={isAr ? 'نسخ ملخص التوصية والرابط' : 'Copy Summary & Link'}
            className={`h-9 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer ${
              copiedLink
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : isDark
                  ? 'bg-white/10 hover:bg-white/20 border-white/25 text-white'
                  : 'bg-[#FBF9F5] hover:bg-emerald-50 border-[#052E1C]/20 text-[#052E1C]'
            }`}
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isAr ? 'نسخ ملخص التوصية' : 'Copy Summary'}</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
