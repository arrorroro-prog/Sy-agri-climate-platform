import React, { useEffect } from 'react';
import { FileText, Handshake, ShieldCheck, X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-modal-title"
      dir="rtl"
      className="fixed inset-0 z-[110] bg-[#052E1C]/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#FBF9F5] border border-emerald-500/30 shadow-2xl overflow-hidden text-[#052E1C]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="deep-forest-surface text-white px-5 sm:px-6 py-4 border-b border-emerald-500/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2
                id="privacy-policy-modal-title"
                className="text-base sm:text-lg font-extrabold text-white truncate"
              >
                سياسة الاستخدام والخصوصية
              </h2>
              <p className="text-[11px] text-emerald-200/85 truncate">
                منصة الزراعة الذكية والتنبؤ المناخي — سوريا
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Arabic Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6 text-sm leading-relaxed text-[#052E1C]/90">
          {/* Section 1 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#052E1C]/12">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <h3 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                أولاً: سياسة الخصوصية وحماية البيانات
              </h3>
            </div>

            <p className="text-[#052E1C]/85">
              نحن في منصة الزراعة الذكية والتنبؤ المناخي نلتزم بحماية خصوصية بياناتك
              الزراعية والشخصية، وتوضّح هذه السياسة كيفية جمع واستخدام وحماية معلوماتك:
            </p>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                البيانات التي نجمعها:
              </h4>
              <ul className="list-disc ps-5 space-y-2 text-[#052E1C]/85">
                <li>
                  <strong className="text-[#052E1C]">بيانات التصفح العام:</strong>{' '}
                  لا نطلب أي معلومات شخصية لتصفح التوقعات المناخية أو استخدام حاسبة
                  الطاقة والري.
                </li>
                <li>
                  <strong className="text-[#052E1C]">بيانات الحساب والتسجيل:</strong>{' '}
                  عند إنشاء حساب عبر بريدك الإلكتروني (Google)، نجمع المعلومات التي
                  تدخلها طوعاً في استمارة التسجيل (الاسم الكامل، المحافظة، رقم
                  التواصل، ونوع النشاط: مزارع، مهندس زراعي، أو صيدلية زراعية).
                </li>
                <li>
                  <strong className="text-[#052E1C]">بيانات المزرعة والسوق:</strong>{' '}
                  المعلومات التي تضيفها حول محاصيلك، مساحات الري، أو منتجاتك المعروضة
                  في السوق المباشر.
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                كيف نستخدم بياناتك:
              </h4>
              <ul className="list-disc ps-5 space-y-2 text-[#052E1C]/85">
                <li>تقديم توصيات زراعية ومناخية دقيقة تناسب منطقتك الجغرافية.</li>
                <li>
                  التحقق من هوية المهندسين الزراعيين والصيدليات الزراعية لضمان موثوقية
                  الاستشارات والمنتجات المعروضة.
                </li>
                <li>
                  تسهيل التواصل بين المزارعين والخبراء أو المشترين في السوق المباشر.
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                سرية البيانات وعدم مشاركتها:
              </h4>
              <ul className="list-disc ps-5 space-y-2 text-[#052E1C]/85">
                <li>
                  <strong className="text-[#052E1C]">خصوصية بيانات المزرعة:</strong>{' '}
                  بيانات مزرعتك ورسائلك الخاصة مع الإدارة معزولة تماماً ولا يطلع عليها
                  أي مستخدم آخر.
                </li>
                <li>
                  <strong className="text-[#052E1C]">عدم البيع أو المشاركة:</strong>{' '}
                  نلتزم بعدم بيع أو تأجير بياناتك الشخصية أو أرقام تواصلك لأي جهات
                  إعلانية أو أطراف خارجية، وتُحجب أرقام الهواتف في السوق المباشر
                  حمايةً لخصوصية الأطراف، ولا تُكشف إلا للطرف المعتمد بعد إصدار تذكرة
                  صفقة مرجعية رسمية (Deal Ticket) عبر الإدارة.
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-emerald-50/75 border border-emerald-700/20 p-4 space-y-1.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                حقوق المستخدم:
              </h4>
              <p className="text-[#052E1C]/85">
                يحق لك في أي وقت طلب تعديل بياناتك أو حذف حسابك وسجلات مزرعتك بالكامل
                عبر التواصل مع إدارة المنصة.
              </p>
            </div>
          </section>

          {/* Section 2 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#052E1C]/12">
              <FileText className="w-5 h-5 text-emerald-700 shrink-0" />
              <h3 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                ثانياً: شروط وسياسة الاستخدام
              </h3>
            </div>

            <p className="text-[#052E1C]/85">
              باستخدامك للمنصة أو تسجيل حساب فيها، فإنك توافق على الضوابط التالية:
            </p>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                التصفح المفتوح والخدمات المقيدة:
              </h4>
              <ul className="list-disc ps-5 space-y-2 text-[#052E1C]/85">
                <li>التوقعات المناخية وحاسبة الري والطاقة متاحة مجاناً للجميع.</li>
                <li>
                  الاستفادة من خدمات حفظ بيانات المزرعة، الاستشارات، والنشر في السوق
                  المباشر تتطلب التسجيل ببريد إلكتروني حقيقي ومفعّل وإكمال استمارة
                  البيانات.
                </li>
              </ul>
            </div>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2">
              <h4 className="text-sm font-extrabold text-emerald-900">
                اعتماد الحسابات المهنية والتجارية:
              </h4>
              <p className="text-[#052E1C]/85">
                تخضع حسابات المهندسين الزراعيين والصيدليات الزراعية للمراجعة والاعتماد
                اليدوي من قِبل إدارة المنصة قبل تفعيل صلاحياتهم الكاملة، وذلك حفاظاً
                على جودة النصائح الزراعية وسلامة المدخلات.
              </p>
            </div>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                ضوابط السوق المباشر والمحتوى:
              </h4>
              <ul className="list-disc ps-5 space-y-2 text-[#052E1C]/85">
                <li>
                  يلتزم المستخدم بدقة المعلومات والأسعار وجودة المنتجات الزراعية
                  المعروضة في السوق المباشر.
                </li>
                <li>
                  يُمنع نشر أي إعلانات وهمية، مواد زراعية محظورة، أو محتوى مسيء، وتحتفظ
                  الإدارة بحق إزالة أي إعلان مخالف أو تعليق الحساب دون إشعار مسبق.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 3 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[#052E1C]/12">
              <Handshake className="w-5 h-5 text-emerald-700 shrink-0" />
              <h3 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                ثالثاً: ميثاق حماية الصفقات والعمولات
              </h3>
            </div>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                التزام الشركاء المعتمدين:
              </h4>
              <p className="text-[#052E1C]/85">
                يلتزم كل شريك معتمد (تاجر، صيدلية زراعية، شركة طاقة شمسية) بنسبة
                العمولة المتفق عليها مسبقاً عن كل صفقة أو عميل محوّل برقم مرجعي من
                المنصة، ويُحظر التواصل المباشر لتجاوز حقوق الوساطة الخاصة بالمنصة.
              </p>
            </div>

            <div className="rounded-xl bg-white border border-[#052E1C]/10 p-4 space-y-2.5">
              <h4 className="text-sm font-extrabold text-emerald-900">
                نظام المقاعد المحدودة وإلغاء الاعتماد:
              </h4>
              <p className="text-[#052E1C]/85">
                تخضع الاعتمادات لسياسة المقاعد المحدودة (3 شركاء لكل قطاع في
                المحافظة)، ويحق للإدارة إلغاء شارة الاعتماد واستبدال الشريك فوراً من
                قائمة الانتظار في حال الإخلال بجودة الخدمة أو عدم تسوية العمولات.
              </p>
            </div>
          </section>

          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5">
            <h4 className="text-sm font-extrabold text-amber-900">
              إخلاء المسؤولية الفنية:
            </h4>
            <p className="text-amber-950/85">
              تعتمد التوقعات المناخية وحسابات الطاقة والري على نماذج علمية وبيانات
              رصد متقدمة تهدف لمساعدة المزارع في اتخاذ القرار؛ وهي أدوات استرشادية
              داعمة ولا تُغني عن المعاينة الميدانية المباشرة للتربة والمحصول.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-[#052E1C]/10 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-xl gloss-emerald text-white text-sm font-bold cursor-pointer shadow-sm hover:opacity-95"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
