import React, { useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Factory,
  Megaphone,
  RotateCcw,
  Share2,
  ShoppingBag,
  Sprout,
  Store,
  Truck,
} from 'lucide-react';
import { Language } from '../types';

interface AdminQuickMarketingKitProps {
  lang: Language;
  onStatusMessage?: (msg: string) => void;
}

interface MarketingTemplate {
  id:
    | 'farmers'
    | 'merchants'
    | 'partners'
    | 'wholesale_markets'
    | 'factories_b2b'
    | 'supermarkets';
  badgeAr: string;
  badgeEn: string;
  titleAr: string;
  titleEn: string;
  audienceAr: string;
  audienceEn: string;
  accentClass: string;
  borderClass: string;
  textAr: string;
}

const PLATFORM_URL = 'https://sy-agri-climate-platform.pages.dev';
const COPY_SUCCESS_MSG = 'تم نسخ المنشور بنجاح — جاهز للصق في فيسبوك أو واتساب';

const MARKETING_TEMPLATES: MarketingTemplate[] = [
  {
    id: 'farmers',
    badgeAr: 'القالب 1',
    badgeEn: 'Template 1',
    titleAr: 'للمزارعين — أسعار الغراس والطقس',
    titleEn: 'For Farmers — Seedling Prices & Weather',
    audienceAr: 'مجموعات المزارعين والريف',
    audienceEn: 'Farmer & rural communities',
    accentClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    borderClass: 'border-emerald-400/25',
    textAr: `🌿 بشرى لمزارعينا في كافة المحافظات السورية (14 محافظة)!

📋 الأسعار الرسمية للغراس المثمرة لموسم 2026–2027:
• غراس الزيتون: 100 ل.س جديدة
• غراس الحمضيات: 180 ل.س جديدة
• غراس التفاح واللوزيات: 120–130 ل.س جديدة

❄️ لا تترك محصولك عرضة لتقلبات الطقس!
عبر المنصة الزراعية المناخية السورية تحصل مجاناً على:
✅ تنبؤ مناخي دقيق وتحذيرات مبكرة من موجات الصقيع والحر لكل محافظة (مع قراءة صوتية واضحة بالعربية)
✅ حاسبة ELSO الهندسية لتقدير منظومة الطاقة الشمسية والري لمزرعتك بدقة
✅ نشر عروض محاصيلك مباشرة والتواصل مع المشترين بدون وسطاء

🔗 ادخل الآن مجاناً:
${PLATFORM_URL}

#الزراعة_في_سوريا #أسعار_الغراس #الطقس_الزراعي #الطاقة_الشمسية #مزارعو_سوريا`,
  },
  {
    id: 'merchants',
    badgeAr: 'القالب 2',
    badgeEn: 'Template 2',
    titleAr: 'للتجار والمشترين بالجملة',
    titleEn: 'For Merchants & Wholesale Buyers',
    audienceAr: 'أسواق الهال وتجار الجملة',
    audienceEn: 'Wholesale markets & buyers',
    accentClass: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    borderClass: 'border-amber-400/25',
    textAr: `🚚 دعوة خاصة لتجار الخضار والفواكه والحمضيات والمشترين بالجملة!

🎁 انضم مجاناً خلال فترة الانطلاقة إلى بورصة المحاصيل والأسعار المباشرة (14 محافظة) واستفد من:
✅ نشر طلبات الشراء بالجملة مباشرة بالكميات والأسعار المطلوبة
✅ الوصول المباشر إلى المزارعين والمنتجين في جميع المحافظات السورية بدون وسطاء
✅ متابعة نشرة الأسعار اليومية وخيارات التسليم والشحن والدفع المفضلة لكل صفقة
✅ حجز الكميات والتواصل الفوري عبر واتساب مباشرة من بطاقة العرض

📈 وفّر وقتك وحسّن هامش ربحك بالتعاقد المباشر من أرض المزرعة.

🔗 سجّل حساب تاجر الآن مجاناً:
${PLATFORM_URL}

#بورصة_المحاصيل #تجارة_الجملة #خضار_وفواكه #حمضيات #سوريا`,
  },
  {
    id: 'partners',
    badgeAr: 'القالب 3',
    badgeEn: 'Template 3',
    titleAr: 'لأصحاب المشاتل والصيدليات الزراعية',
    titleEn: 'For Nurseries & Agri-Pharmacies',
    audienceAr: 'المشاتل والصيدليات والشركاء',
    audienceEn: 'Nurseries & agri-input suppliers',
    accentClass: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    borderClass: 'border-sky-400/25',
    textAr: `🌱 هل تملك مشتلاً زراعياً أو صيدلية زراعية؟

🎁 عرض الانطلاقة: فعّل حساب «شريك موثق» مجاناً بالكامل لمدة 30 يوماً!

مع المنصة الزراعية المناخية السورية يمكنك:
✅ الحصول على شارة «شريك موثق» تزيد ثقة المزارعين بك
✅ عرض الغراس والمبيدات والأسمدة والمستلزمات الزراعية بالصور والأسعار
✅ الوصول المباشر لمزارعي محافظتك واستقبال طلباتهم عبر واتساب دون عمولات وسيطة
✅ إبراز عروضك ومواسمك الزراعية طوال الشهر أمام آلاف المهتمين

🚀 ابدأ الآن واستفد من الشهر التجريبي المجاني قبل انتهاء عرض الانطلاقة!

🔗 فعّل حسابك عبر المنصة:
${PLATFORM_URL}

#صيدلية_زراعية #مشاتل_سوريا #مستلزمات_زراعية #شريك_موثق #الزراعة_الحديثة`,
  },
  {
    id: 'wholesale_markets',
    badgeAr: 'القالب 4',
    badgeEn: 'Template 4',
    titleAr: 'لتجار الجملة في أسواق الهال (حلب، دمشق، حمص، حماة)',
    titleEn: 'For Wholesale Markets (Aleppo, Damascus, Homs, Hama)',
    audienceAr: 'أسواق الهال وتجار الجملة',
    audienceEn: 'Wholesale markets & traders',
    accentClass: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    borderClass: 'border-amber-400/25',
    textAr: `تحية طيبة أستاذ [اسم التاجر / الشركة]، معكم مكتب التنسيق التجاري في منظومة ELSO للتوريد الزراعي المباشر من الساحل السوري. نضع بين أيديكم حصص توريد مباشرة من بساتين ريف اللاذقية (السامية، جبلة، القرداحة) لأجود أصناف الحمضيات الشتوية (برتقال أبو صرة، ليمون حامض، يوسفي) بسعر أرض المزرعة مباشرة وبدون أي حلقات وساطة. نضمن لكم: فرز وتوضيب دقيق (نخب أول / تجاري)، توثيق بصري قبل التحميل، وتنسيق النقل عبر شركات شحن معتمدة إلى باب مستودعكم في الموعد المحدد. للطلب أو الاطلاع على تسعيرة اليوم: ${PLATFORM_URL}`,
  },
  {
    id: 'factories_b2b',
    badgeAr: 'القالب 5',
    badgeEn: 'Template 5',
    titleAr: 'لمعامل العصائر والمربيات والمصانع الغذائية (B2B)',
    titleEn: 'For Juice, Jam & Food Factories (B2B)',
    audienceAr: 'المصانع والمعامل الغذائية',
    audienceEn: 'Industrial B2B procurement',
    accentClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    borderClass: 'border-emerald-400/25',
    textAr: `تحية طيبة لإدارة المشتريات في شركة / معمل [اسم المعمل] المحترمين، معكم إدارة منظومة ELSO لسلاسل الإمداد الزراعية. يسرنا إتاحة عقود توريد دورية (أسبوعية / شهرية) من حمضيات الساحل السوري المخصصة للتصنيع والعصر، بكميات مرنة تبدأ من 10 أطنان وتصل إلى 100 طن، مع تثبيت الأسعار والاستلام المنتظم من بساتيننا المعتمدة في اللاذقية وطرطوس. يسعدنا تزويدكم بعرض السعر الاسترشادي اليومي واصل إلى مقر معملكم عبر: ${PLATFORM_URL}`,
  },
  {
    id: 'supermarkets',
    badgeAr: 'القالب 6',
    badgeEn: 'Template 6',
    titleAr: 'للسوبرماركت الكبرى والمطاعم وشركات التوزيع',
    titleEn: 'For Supermarkets, Restaurants & Distributors',
    audienceAr: 'السوبرماركت والمطاعم والتوزيع',
    audienceEn: 'Retail chains & HoReCa',
    accentClass: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    borderClass: 'border-sky-400/25',
    textAr: `تحية طيبة لإدارة [اسم السوبرماركت / الشركة]، نقدم لكم عبر منظومة ELSO خدمة التوريد المباشر للفواكه والخضروات الطازجة (نخب أول مفروز ومُعبأ بعناية) من مزارع الساحل السوري إلى فروعكم مباشرة. نضمن لكم جودة عالية، مواعيد تسليم دقيقة، وفواتير توريد واضحة وشفافة توفر عليكم تكاليف الوسطاء. لطلب عينة توريد أولى أو مراجعة تسعيرة اليوم: ${PLATFORM_URL}`,
  },
];

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function getTemplateIcon(id: MarketingTemplate['id']) {
  if (id === 'farmers') return Sprout;
  if (id === 'merchants') return Truck;
  if (id === 'wholesale_markets') return Building2;
  if (id === 'factories_b2b') return Factory;
  if (id === 'supermarkets') return ShoppingBag;
  return Store;
}

export const AdminQuickMarketingKit: React.FC<AdminQuickMarketingKitProps> = ({
  lang,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const [drafts, setDrafts] = useState<Record<MarketingTemplate['id'], string>>(() => ({
    farmers: MARKETING_TEMPLATES[0].textAr,
    merchants: MARKETING_TEMPLATES[1].textAr,
    partners: MARKETING_TEMPLATES[2].textAr,
    wholesale_markets: MARKETING_TEMPLATES[3].textAr,
    factories_b2b: MARKETING_TEMPLATES[4].textAr,
    supermarkets: MARKETING_TEMPLATES[5].textAr,
  }));
  const [copiedId, setCopiedId] = useState<MarketingTemplate['id'] | null>(null);
  const [copyBanner, setCopyBanner] = useState<string>('');

  const handleCopy = async (template: MarketingTemplate) => {
    const text = drafts[template.id] ?? template.textAr;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(template.id);
      setCopyBanner(COPY_SUCCESS_MSG);
      onStatusMessage?.(COPY_SUCCESS_MSG);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === template.id ? null : prev));
      }, 2800);
      window.setTimeout(() => {
        setCopyBanner((prev) => (prev === COPY_SUCCESS_MSG ? '' : prev));
      }, 4500);
    } else {
      const fallbackMsg = isAr
        ? 'تعذر النسخ التلقائي — يرجى تحديد النص ونسخه يدوياً.'
        : 'Automatic copy failed — please select and copy the text manually.';
      setCopyBanner(fallbackMsg);
      onStatusMessage?.(fallbackMsg);
    }
  };

  const handleReset = (template: MarketingTemplate) => {
    setDrafts((prev) => ({
      ...prev,
      [template.id]: template.textAr,
    }));
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="mt-6 bg-[#042316]/90 border border-emerald-400/25 rounded-2xl p-5 space-y-4 shadow-xl"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-1">
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'أداة المشرفة العليا · النشر اليومي على فيسبوك وواتساب'
                : 'Super Admin Tool · Daily Facebook & WhatsApp Publishing'}
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
            <span>
              {isAr
                ? 'حقيبة التسويق السريع (منشورات جاهزة)'
                : 'Quick Marketing Kit (Ready Posts)'}
            </span>
          </h3>
          <p className="text-xs text-emerald-100/75 mt-1">
            {isAr
              ? 'يمكنك تعديل أي نص مباشرة داخل المربع قبل نسخه ومشاركته مع المزارعين أو التجار أو الشركاء.'
              : 'Edit any template inline before copying and sharing with farmers, merchants, or partners.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] font-bold text-emerald-200 self-start sm:self-center">
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? `${MARKETING_TEMPLATES.length} قوالب جاهزة` : `${MARKETING_TEMPLATES.length} Ready Templates`}</span>
        </div>
      </div>

      {copyBanner && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl bg-emerald-500/20 border border-emerald-400/45 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-emerald-100 flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{copyBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {MARKETING_TEMPLATES.map((tpl) => {
          const Icon = getTemplateIcon(tpl.id);
          const value = drafts[tpl.id] ?? tpl.textAr;
          const isModified = value !== tpl.textAr;
          const isCopied = copiedId === tpl.id;
          const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(value)}`;
          const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
            PLATFORM_URL
          )}&quote=${encodeURIComponent(value)}`;

          return (
            <div
              key={tpl.id}
              className={`bg-white/5 border ${tpl.borderClass} rounded-2xl p-4 flex flex-col gap-3`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-extrabold ${tpl.accentClass}`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      {isAr ? tpl.badgeAr : tpl.badgeEn}
                    </span>
                    <span className="text-[11px] text-emerald-100/65 font-semibold truncate">
                      {isAr ? tpl.audienceAr : tpl.audienceEn}
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold text-white leading-snug">
                    {isAr ? tpl.titleAr : tpl.titleEn}
                  </h4>
                </div>

                {isModified && (
                  <button
                    type="button"
                    onClick={() => handleReset(tpl)}
                    title={isAr ? 'استعادة النص الأصلي' : 'Reset to default'}
                    aria-label={isAr ? 'استعادة النص الأصلي' : 'Reset to default'}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-200 transition cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <textarea
                dir="rtl"
                rows={10}
                value={value}
                onChange={(e) =>
                  setDrafts((prev) => ({
                    ...prev,
                    [tpl.id]: e.target.value,
                  }))
                }
                aria-label={isAr ? tpl.titleAr : tpl.titleEn}
                className="w-full min-h-[210px] resize-y rounded-xl bg-[#031910]/90 border border-white/15 focus:border-emerald-400/70 focus:outline-none focus:ring-2 focus:ring-emerald-400/25 p-3 text-xs leading-relaxed text-emerald-50 font-medium"
              />

              <div className="flex flex-wrap items-center gap-2 pt-0.5 mt-auto">
                <button
                  type="button"
                  onClick={() => void handleCopy(tpl)}
                  className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    isCopied
                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-950/40'
                      : 'gloss-emerald text-white'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'نسخ النص 📋' : 'Copy Post 📋'}</span>
                    </>
                  )}
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-2.5 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/35 text-[11px] font-bold text-emerald-100 transition"
                >
                  {isAr ? 'واتساب' : 'WhatsApp'}
                </a>

                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-2.5 py-2 rounded-xl bg-sky-600/25 hover:bg-sky-600/40 border border-sky-400/35 text-[11px] font-bold text-sky-100 transition"
                >
                  {isAr ? 'فيسبوك' : 'Facebook'}
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
