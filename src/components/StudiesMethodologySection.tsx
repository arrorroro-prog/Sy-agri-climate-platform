import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Lock,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { FinancialRecord, Language } from '../types';
import { PortalAccessGrant } from './AuthorizedAccessPortalModal';
import { FinancialModelOperationsPanel } from './FinancialModelOperationsPanel';

interface StudiesMethodologySectionProps {
  lang: Language;
  onBackToHome?: () => void;
  portalGrant?: PortalAccessGrant | null;
  isSuperAdmin?: boolean;
  firestoreFinancialRecords?: FinancialRecord[];
  onRequestAdminPortal?: () => void;
}

type PillarId = 'agile' | 'governance' | 'costs' | 'quality' | 'roadmap';

export const StudiesMethodologySection: React.FC<StudiesMethodologySectionProps> = ({
  lang,
  onBackToHome,
  portalGrant = null,
  isSuperAdmin = false,
  firestoreFinancialRecords = [],
  onRequestAdminPortal,
}) => {
  const isAr = lang === 'ar';

  const [expanded, setExpanded] = useState<Record<PillarId, boolean>>({
    agile: true,
    governance: true,
    costs: false,
    quality: false,
    roadmap: false,
  });

  // Interactive Reverse-Division Pricing Model (Pillar 3)
  const [unitCost, setUnitCost] = useState<number>(100);
  const [targetMarginPct, setTargetMarginPct] = useState<number>(20);

  const togglePillar = (id: PillarId) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allExpanded = Object.values(expanded).every(Boolean);
  const toggleAll = () => {
    const next = !allExpanded;
    setExpanded({
      agile: next,
      governance: next,
      costs: next,
      quality: next,
      roadmap: next,
    });
  };

  const jumpToPillar = (id: PillarId) => {
    setExpanded((prev) => ({ ...prev, [id]: true }));
    window.setTimeout(() => {
      const el = document.getElementById(`pillar-${id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const reversePricing = useMemo(() => {
    const safeCost = Math.max(1, Number.isFinite(unitCost) ? unitCost : 0);
    const safeMargin = Math.min(85, Math.max(1, Number.isFinite(targetMarginPct) ? targetMarginPct : 1));
    const protectedPrice = safeCost / (1 - safeMargin / 100);
    const protectedProfit = protectedPrice - safeCost;
    const naivePrice = safeCost * (1 + safeMargin / 100);
    const naiveProfit = naivePrice - safeCost;
    const naiveRealMarginPct = naivePrice > 0 ? (naiveProfit / naivePrice) * 100 : 0;
    const erosionDiff = protectedPrice - naivePrice;

    return {
      safeCost,
      safeMargin,
      protectedPrice,
      protectedProfit,
      naivePrice,
      naiveRealMarginPct,
      erosionDiff,
    };
  }, [unitCost, targetMarginPct]);

  const fmt = (val: number, decimals = 2) =>
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(val);

  const pillarQuickLinks: { id: PillarId; num: string; ar: string; en: string }[] = [
    { id: 'agile', num: '01', ar: 'الإدارة الرشيقة وKPIs', en: 'Agile & KPIs' },
    { id: 'governance', num: '02', ar: 'الحوكمة وRBAC', en: 'Governance & RBAC' },
    { id: 'costs', num: '03', ar: 'PLCC وCVP والقسمة العكسية', en: 'PLCC, CVP & Pricing' },
    { id: 'quality', num: '04', ar: 'التوثيق وتذاكر الصفقات', en: 'Verification & Tickets' },
    { id: 'roadmap', num: '05', ar: 'خارطة 4 أسابيع', en: '4-Week Roadmap' },
  ];

  const kpiCards = [
    {
      groupAr: 'النمو والانتشار',
      groupEn: 'Growth & Reach',
      metricAr: 'عدد الشركاء المعتمدين لكل محافظة',
      metricEn: 'Approved partners per governorate',
      cadenceAr: 'أسبوعي',
      cadenceEn: 'Weekly',
      targetAr: 'تغطية تدريجية للمحافظات الـ 14',
      targetEn: 'Progressive 14-governorate coverage',
    },
    {
      groupAr: 'كفاءة العمليات',
      groupEn: 'Ops Efficiency',
      metricAr: 'زمن التحويل من تسجيل إلى اعتماد',
      metricEn: 'Registration-to-approval cycle time',
      cadenceAr: 'لكل دورة Sprint',
      cadenceEn: 'Per Sprint',
      targetAr: 'أقل من 48 ساعة عمل',
      targetEn: 'Under 48 business hours',
    },
    {
      groupAr: 'جودة البيانات',
      groupEn: 'Data Quality',
      metricAr: 'نسبة الطلبات المكتملة دون إعادة إدخال',
      metricEn: 'First-pass complete applications',
      cadenceAr: 'مستمر',
      cadenceEn: 'Continuous',
      targetAr: 'أعلى من 92%',
      targetEn: 'Above 92%',
    },
    {
      groupAr: 'الأداء المالي',
      groupEn: 'Financial Health',
      metricAr: 'العائد على الاستثمار (ROI) ومعدل التجديد',
      metricEn: 'ROI % & renewal retention rate',
      cadenceAr: 'شهري',
      cadenceEn: 'Monthly',
      targetAr: 'ROI إيجابي وتنبيه تجديد قبل 7 أيام',
      targetEn: 'Positive ROI & 7-day renewal alerts',
    },
  ];

  const sprintCycles = [
    {
      step: '01',
      titleAr: 'التخطيط بالبيانات',
      titleEn: 'Data-Led Planning',
      descAr: 'اختيار أولويات الأسبوع بناءً على فجوات المحافظات وطلبات السوق الفعلية.',
      descEn: 'Prioritize weekly goals using governorate gaps and real market demand.',
    },
    {
      step: '02',
      titleAr: 'التنفيذ السريع',
      titleEn: 'Focused Execution',
      descAr: 'مهام قصيرة واضحة بين الإدارة والعمليات والتسويق بدون تشتيت.',
      descEn: 'Short, focused deliverables across leadership, ops, and marketing.',
    },
    {
      step: '03',
      titleAr: 'القياس عبر KPIs',
      titleEn: 'KPI Measurement',
      descAr: 'رصد التحويلات، جودة البيانات، الإيرادات، والبدلات من لوحة الإدارة.',
      descEn: 'Track conversions, data quality, revenue, and allowances in real time.',
    },
    {
      step: '04',
      titleAr: 'المراجعة والتحسين',
      titleEn: 'Retrospective & Pivot',
      descAr: 'تعديل المسار والتسعير أو الرسائل التسويقية قبل بداية الدورة التالية.',
      descEn: 'Adjust outreach, pricing, and workflows ahead of the next Sprint.',
    },
  ];

  const governanceRoles = [
    {
      badgeAr: 'المستوى 1 · صلاحية كاملة',
      badgeEn: 'Tier 1 · Full Control',
      titleAr: 'الإدارة العليا (Super Admin)',
      titleEn: 'Executive / Super Admin',
      accent: 'border-emerald-500/35 bg-emerald-50/70',
      iconWrap: 'bg-[#052E1C] text-emerald-300',
      icon: <ShieldCheck className="w-5 h-5" />,
      dutiesAr: [
        'الاعتماد النهائي للشركاء وإصدار الرموز الرسمية (ELSO-001).',
        'تحديد وحفظ نسب العمولات السرية وسجلات المتابعة (CRM).',
        'إدارة السجل المالي، المصاريف، بدلات المسوقين، ومؤشر ROI.',
        'إدارة صلاحيات الموظفين ومراجعة قواعد الأمان والبيانات.',
      ],
      dutiesEn: [
        'Final partner approval and official ELSO code issuance.',
        'Set confidential commission rates and CRM follow-up notes.',
        'Manage financial ledger, expenses, allowances, and ROI.',
        'Assign staff permissions and audit data access rules.',
      ],
      boundaryAr: 'وصول معزول تماماً للمعلومات المالية والسرية.',
      boundaryEn: 'Isolated access to confidential financial data.',
    },
    {
      badgeAr: 'المستوى 2 · إدخال وتحقق أولي',
      badgeEn: 'Tier 2 · Stage-1 Ops',
      titleAr: 'العمليات وإدخال البيانات (Data Entry)',
      titleEn: 'Operations & Data Entry',
      accent: 'border-sky-300/70 bg-sky-50/60',
      iconWrap: 'bg-sky-700 text-white',
      icon: <UserCheck className="w-5 h-5" />,
      dutiesAr: [
        'استقبال طلبات الانضمام وإدخال بيانات المزارعين والتجار والصيدليات والشركات.',
        'التحقق المبدئي من دقة المحافظة والعنوان ورقم التواصل والإحداثيات.',
        'رفع الملفات إلى المرحلة الأولى (تسجيل) بانتظار توثيق الإدارة.',
      ],
      dutiesEn: [
        'Capture join leads and register farmers, merchants, pharmacies, and solar firms.',
        'Validate governorate, address, phone, and map coordinates.',
        'Submit records to Stage 1 (Registered) for admin review.',
      ],
      boundaryAr: 'محجوب تقنياً عن العمولات السرية، CRM، والتقارير المالية.',
      boundaryEn: 'Technically blocked from commissions, CRM, and finance.',
    },
    {
      badgeAr: 'المستوى 3 · نمو ميداني وتوعية',
      badgeEn: 'Tier 3 · Growth & Field',
      titleAr: 'التسويق والشراكات الميدانية (Marketing)',
      titleEn: 'Marketing & Field Outreach',
      accent: 'border-amber-300/70 bg-amber-50/60',
      iconWrap: 'bg-amber-600 text-white',
      icon: <Megaphone className="w-5 h-5" />,
      dutiesAr: [
        'استقطاب شركاء جدد في المحافظات ذات الأولوية ومتابعة تفاعل الزوار.',
        'إعداد النشرات التوعوية والزراعية وإطلاق الحملات الموسمية.',
        'ربط كل شريك باسم المسوق المسؤول وتوثيق بدلات المواصلات بشفافية.',
      ],
      dutiesEn: [
        'Recruit new partners in priority governorates and engage visitors.',
        'Publish seasonal agronomic advisories and outreach campaigns.',
        'Attribute partners to assigned marketers with tracked allowances.',
      ],
      boundaryAr: 'تقييم الأداء يتم عبر عدد التحويلات المعتمدة والتكلفة لكل شريك.',
      boundaryEn: 'Measured by approved conversions and cost per partner.',
    },
  ];

  const plccStages = [
    {
      phaseAr: '1. التأسيس والبحث',
      phaseEn: '1. Build & R&D',
      costAr: 'تكاليف ثابتة أولية: تطوير المنصة، بنية البيانات، وهوية العلامة.',
      costEn: 'Upfront fixed costs: platform build, data schema, and brand.',
    },
    {
      phaseAr: '2. الإطلاق والاستحواذ',
      phaseEn: '2. Launch & Acquisition',
      costAr: 'تكاليف متغيرة: بدلات مواصلات المسوقين، حملات ميدانية، ودعم التسجيل.',
      costEn: 'Variable costs: marketer allowances, field campaigns, onboarding.',
    },
    {
      phaseAr: '3. النمو والتشغيل',
      phaseEn: '3. Growth & Ops',
      costAr: 'تكاليف مختلطة: الاستضافة السحابية، خدمة العملاء، والتحقق الدوري.',
      costEn: 'Mixed costs: cloud hosting, partner support, and verification.',
    },
    {
      phaseAr: '4. الاستدامة والتوسع',
      phaseEn: '4. Sustainability',
      costAr: 'موازنة التجديدات والعمولات مع هامش صافي يحمي استمرارية التطوير.',
      costEn: 'Balance renewals and commissions with durable net margin.',
    },
  ];

  const roadmapWeeks = [
    {
      weekAr: 'الأسبوع الأول',
      weekEn: 'Week 1',
      sprintAr: 'Sprint 1 · التأسيس والحوكمة',
      sprintEn: 'Sprint 1 · Foundation & Governance',
      badgeClass: 'bg-[#052E1C] text-emerald-200',
      tasksAr: [
        'تثبيت هيكل البيانات وقواعد الصلاحيات (RBAC) وعزل البيانات السرية.',
        'تجهيز قوالب العقود الرقمية ونسب العمولات المعتمدة لكل دور.',
        'تهيئة لوحة الإدارة المالية ومؤشرات KPIs الأساسية.',
      ],
      tasksEn: [
        'Finalize data model, RBAC policies, and secret-data isolation.',
        'Standardize partner agreements and baseline commission tiers.',
        'Prepare the financial ledger and core KPI baseline.',
      ],
      kpiAr: 'مؤشر النجاح: جاهزية 100% لبوابة التسجيل وقواعد الأمان دون أخطاء.',
      kpiEn: 'Success KPI: 100% secure registration portal & RBAC readiness.',
    },
    {
      weekAr: 'الأسبوع الثاني',
      weekEn: 'Week 2',
      sprintAr: 'Sprint 2 · الإدخال والتوثيق التجريبي',
      sprintEn: 'Sprint 2 · Pilot Onboarding',
      badgeClass: 'bg-sky-700 text-white',
      tasksAr: [
        'تدريب فريق إدخال البيانات على نموذج الشركاء ذي الأدوار الخمسة.',
        'تسجيل وتوثيق الدفعة الأولى (صيدليات، تجار، وشركات طاقة شمسية).',
        'إصدار أول رموز شركاء رسمية (ELSO-001 وما يليها) واختبار الخريطة.',
      ],
      tasksEn: [
        'Train data entry staff on the 5-role registration workflow.',
        'Onboard and verify the pilot batch (pharmacies, merchants, solar).',
        'Issue first official ELSO partner codes and verify map visibility.',
      ],
      kpiAr: 'مؤشر النجاح: اعتماد 15–20 شريكاً تجريبياً بنسبة اكتمال بيانات ≥ 90%.',
      kpiEn: 'Success KPI: 15–20 verified pilot partners at ≥ 90% completeness.',
    },
    {
      weekAr: 'الأسبوع الثالث',
      weekEn: 'Week 3',
      sprintAr: 'Sprint 3 · البورصة وتذاكر الصفقات',
      sprintEn: 'Sprint 3 · Exchange & Deal Tickets',
      badgeClass: 'bg-amber-600 text-white',
      tasksAr: [
        'تفعيل تذاكر الصفقات (#ELSO-YYYY-XXX) لطلبات الطاقة الشمسية والسوق.',
        'ربط كل إحالة بجهة معتمدة وتتبع حالتها حتى التعاقد والتحصيل.',
        'تسجيل أول دورة إيرادات وبدلات مواصلات في السجل المالي.',
      ],
      tasksEn: [
        'Activate deal tickets (#ELSO-YYYY-XXX) for solar and market leads.',
        'Route referrals to verified partners through contracting & collection.',
        'Log the first revenue and marketer allowance entries in finance.',
      ],
      kpiAr: 'مؤشر النجاح: معالجة أول 10 تذاكر صفقة وتوثيق 100% من الحركات المالية.',
      kpiEn: 'Success KPI: Process first 10 deal tickets with 100% ledger logging.',
    },
    {
      weekAr: 'الأسبوع الرابع',
      weekEn: 'Week 4',
      sprintAr: 'Sprint 4 · القياس المالي والتوسع',
      sprintEn: 'Sprint 4 · Analytics & Scaling',
      badgeClass: 'gloss-emerald text-white',
      tasksAr: [
        'مراجعة مؤشر ROI وتوزيع مصادر الدخل ونقطة التعادل (CVP).',
        'تحليل خريطة الانتشار عبر المحافظات الـ 14 لتوجيه حملات الشهر التالي.',
        'متابعة تنبيهات تجديد CRM وتطوير خطة الشهر الثاني.',
      ],
      tasksEn: [
        'Review ROI %, revenue source mix, and break-even (CVP) metrics.',
        'Analyze 14-governorate partner density to steer next month’s push.',
        'Act on 7-day CRM renewal alerts and lock Month-2 Sprint plan.',
      ],
      kpiAr: 'مؤشر النجاح: تقرير أداء شامل + استهداف رفع معدل التحويل 25%.',
      kpiEn: 'Success KPI: Complete executive report + target +25% conversion.',
    },
  ];

  return (
    <section
      aria-label={isAr ? 'الدراسات والمنهجية المتقدمة' : 'Studies & Methodology'}
      className="space-y-5 sm:space-y-6"
    >
      {/* Hero Banner */}
      <div className="deep-forest-surface text-white rounded-3xl p-6 sm:p-8 lg:p-10 border border-emerald-400/25 shadow-sm overflow-hidden">
        <div className="max-w-4xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-emerald-300/30 text-emerald-200 text-xs font-bold">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? 'الدراسات والنموذج المالي · إطار العمل العلمي والمحاسبي'
                : 'Studies & Financial Model · Scientific & Accounting Framework'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight text-white">
            {isAr
              ? 'منظومة الدراسات التطبيقية: الاقتصاد الإداري، الإدارة الرشيقة، وعلوم البيانات'
              : 'Applied Studies Framework: Managerial Economics, Agile & Data Science'}
          </h1>

          <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-3xl">
            {isAr
              ? 'إطار علمي متكامل يدمج النمذجة المالية، تحليل البيانات، والنهج التكراري المرن لضمان استدامة النمو وحماية العوائد.'
              : 'An integrated scientific framework combining financial modeling, data analytics, and iterative agile execution to ensure sustainable growth and protected margins.'}
          </p>

          {/* Compact Key Framework Numbers */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {[
              { val: '3', lblAr: 'مجالات علمية واقتصادية رئيسية', lblEn: 'Scientific Domains' },
              { val: '5', lblAr: 'محاور تنفيذية تفصيلية', lblEn: 'Detailed Pillars' },
              { val: '14', lblAr: 'محافظة ضمن النطاق', lblEn: 'Syrian Governorates' },
              { val: '4', lblAr: 'أسابيع خارطة تنفيذ رشيقة', lblEn: 'Week Agile Roadmap' },
            ].map((item) => (
              <div
                key={item.lblAr}
                className="rounded-2xl bg-white/[0.08] border border-white/15 px-3.5 py-3"
              >
                <div className="text-xl sm:text-2xl font-extrabold text-emerald-300 font-mono-tabular">
                  {item.val}
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-white/80 mt-0.5">
                  {isAr ? item.lblAr : item.lblEn}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Navigation Strip + Expand/Collapse Control */}
        <div className="mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {pillarQuickLinks.map((lnk) => (
              <button
                key={lnk.id}
                type="button"
                onClick={() => jumpToPillar(lnk.id)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-emerald-500/25 border border-white/15 hover:border-emerald-300/45 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span className="font-mono-tabular text-emerald-300">{lnk.num}</span>
                <span>{isAr ? lnk.ar : lnk.en}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAll}
              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold cursor-pointer transition-colors whitespace-nowrap"
            >
              {allExpanded
                ? isAr
                  ? 'طي جميع المحاور'
                  : 'Collapse All'
                : isAr
                  ? 'توسيع جميع المحاور'
                  : 'Expand All'}
            </button>
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
              >
                {isAr ? 'العودة للرئيسية' : 'Back Home'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Financial Operations & Base Commission Control Panel */}
      <FinancialModelOperationsPanel
        lang={lang}
        portalGrant={portalGrant}
        isSuperAdmin={isSuperAdmin}
        firestoreFinancialRecords={firestoreFinancialRecords}
        onRequestAdminPortal={onRequestAdminPortal}
      />

      {/* 3 Core Scientific & Economic Classification Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => jumpToPillar('costs')}
          className="text-start rounded-2xl bg-white border-2 border-amber-400/55 hover:border-amber-500 p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col gap-3 group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Calculator className="w-5 h-5" />
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-extrabold whitespace-nowrap">
              {isAr ? 'المحور الأول' : 'Domain 01'}
            </span>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold text-[#052E1C] group-hover:text-amber-800 transition-colors leading-snug">
              {isAr ? 'الاقتصاد الإداري والنمذجة المالية' : 'Managerial Economics & Financial Modeling'}
            </h2>
            <div dir="ltr" className="text-[11px] font-bold font-mono-tabular text-amber-700 text-start">
              Managerial Economics
            </div>
            <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed pt-1">
              {isAr
                ? 'يعرض دراسة تكلفة دورة حياة المنتج (PLCC)، معادلة التسعير الديناميكية، ونقطة التعادل.'
                : 'Covers Product Life Cycle Costing (PLCC), dynamic reverse-division pricing, and break-even analysis.'}
            </p>
          </div>
          <div className="mt-auto pt-3 border-t border-[#052E1C]/10 flex flex-wrap gap-1.5 text-[11px] font-bold text-[#052E1C]/75">
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">PLCC</span>
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">
              {isAr ? 'التسعير الديناميكي' : 'Dynamic Pricing'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">
              {isAr ? 'نقطة التعادل CVP' : 'Break-Even CVP'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpToPillar('agile')}
          className="text-start rounded-2xl bg-white border-2 border-emerald-500/45 hover:border-emerald-600 p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col gap-3 group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl gloss-emerald text-white flex items-center justify-center shrink-0 shadow-xs">
              <RefreshCw className="w-5 h-5" />
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-extrabold whitespace-nowrap">
              {isAr ? 'المحور الثاني' : 'Domain 02'}
            </span>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold text-[#052E1C] group-hover:text-emerald-800 transition-colors leading-snug">
              {isAr ? 'الإدارة الرشيقة وحوكمة العمليات' : 'Agile Management & Operations Governance'}
            </h2>
            <div dir="ltr" className="text-[11px] font-bold font-mono-tabular text-emerald-700 text-start">
              Agile &amp; Lean Approach
            </div>
            <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed pt-1">
              {isAr
                ? 'يعرض النهج التكراري (Sprints)، نظام الاعتماد الثلاثي، وخارطة التوسع المستقبلية للفريق.'
                : 'Covers iterative Sprints, the 3-stage verification workflow, and the team scaling roadmap.'}
            </p>
          </div>
          <div className="mt-auto pt-3 border-t border-[#052E1C]/10 flex flex-wrap gap-1.5 text-[11px] font-bold text-[#052E1C]/75">
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">Sprints</span>
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">
              {isAr ? 'الاعتماد الثلاثي' : '3-Stage Approval'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">
              {isAr ? 'خارطة التوسع' : 'Scaling Roadmap'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => jumpToPillar('quality')}
          className="text-start rounded-2xl bg-white border-2 border-sky-500/45 hover:border-sky-600 p-5 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col gap-3 group"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#052E1C] text-emerald-300 flex items-center justify-center shrink-0 shadow-xs">
              <BarChart3 className="w-5 h-5" />
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-[11px] font-extrabold whitespace-nowrap">
              {isAr ? 'المحور الثالث' : 'Domain 03'}
            </span>
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold text-[#052E1C] group-hover:text-sky-800 transition-colors leading-snug">
              {isAr ? 'علوم البيانات واقتصاديات المنصات' : 'Data Science & Platform Economics'}
            </h2>
            <div dir="ltr" className="text-[11px] font-bold font-mono-tabular text-sky-700 text-start">
              Data Science &amp; Platform Economics
            </div>
            <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed pt-1">
              {isAr
                ? 'يعرض تحليل سلاسل التوريد، مؤشرات الأداء (KPIs)، ونظام حماية الصفقات والوساطة.'
                : 'Covers supply-chain analytics, KPI measurement frameworks, and Deal Ticket brokerage protection.'}
            </p>
          </div>
          <div className="mt-auto pt-3 border-t border-[#052E1C]/10 flex flex-wrap gap-1.5 text-[11px] font-bold text-[#052E1C]/75">
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">
              {isAr ? 'تحليل سلاسل التوريد' : 'Supply Chain'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">KPIs</span>
            <span className="px-2 py-0.5 rounded-md bg-[#FBF9F5] border border-[#052E1C]/10">
              {isAr ? 'حماية الصفقات' : 'Deal Protection'}
            </span>
          </div>
        </button>
      </div>

      {/* PILLAR 1: Data-Driven Agile Management */}
      <article
        id="pillar-agile"
        className="bg-white border border-[#052E1C]/12 rounded-2xl shadow-xs overflow-hidden scroll-mt-28"
      >
        <button
          type="button"
          onClick={() => togglePillar('agile')}
          aria-expanded={expanded.agile}
          className="w-full p-5 sm:p-6 text-start flex items-center justify-between gap-4 hover:bg-[#FBF9F5]/80 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl gloss-emerald text-white flex items-center justify-center shrink-0 shadow-sm">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-emerald-700 font-mono-tabular">
                {isAr ? 'المحور الأول · 01' : 'Pillar 01'}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-[#052E1C] mt-0.5">
                {isAr
                  ? 'المنهجية الإدارية الرشيقة (Data-Driven Agile Management)'
                  : 'Data-Driven Agile Management'}
              </h2>
              <p className="text-xs sm:text-sm text-[#052E1C]/70 mt-1 leading-relaxed">
                {isAr
                  ? 'تقسيم العمل إلى دورات تطوير قصيرة (Sprints) تُقاس نتائجها بمؤشرات أداء واضحة (KPIs) بدلاً من الخطط السنوية الجامدة.'
                  : 'Iterative development Sprints governed by measurable KPIs instead of rigid annual plans.'}
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#F3EFE6] text-[#052E1C] flex items-center justify-center shrink-0">
            {expanded.agile ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {expanded.agile && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[#052E1C]/10 space-y-5">
            {/* 4-Step Sprint Loop */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {sprintCycles.map((c) => (
                <div
                  key={c.step}
                  className="rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/10 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold font-mono-tabular text-emerald-700">
                      {c.step}
                    </span>
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  </div>
                  <h3 className="text-sm font-extrabold text-[#052E1C]">
                    {isAr ? c.titleAr : c.titleEn}
                  </h3>
                  <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                    {isAr ? c.descAr : c.descEn}
                  </p>
                </div>
              ))}
            </div>

            {/* KPIs Grid */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#052E1C]">
                <Target className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {isAr
                    ? 'مصفوفة مؤشرات الأداء الأساسية (KPI Matrix)'
                    : 'Core KPI Measurement Matrix'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {kpiCards.map((k) => (
                  <div
                    key={k.groupAr}
                    className="rounded-xl bg-white border border-[#052E1C]/12 p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <span className="text-[11px] font-bold text-emerald-700">
                        {isAr ? k.groupAr : k.groupEn}
                      </span>
                      <div className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
                        {isAr ? k.metricAr : k.metricEn}
                      </div>
                      <div className="text-xs text-[#052E1C]/70">
                        {isAr ? `المستهدف: ${k.targetAr}` : `Target: ${k.targetEn}`}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#F3EFE6] text-[#052E1C] text-[11px] font-bold whitespace-nowrap shrink-0">
                      {isAr ? k.cadenceAr : k.cadenceEn}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </article>

      {/* PILLAR 2: Governance & RBAC */}
      <article
        id="pillar-governance"
        className="bg-white border border-[#052E1C]/12 rounded-2xl shadow-xs overflow-hidden scroll-mt-28"
      >
        <button
          type="button"
          onClick={() => togglePillar('governance')}
          aria-expanded={expanded.governance}
          className="w-full p-5 sm:p-6 text-start flex items-center justify-between gap-4 hover:bg-[#FBF9F5]/80 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#052E1C] text-emerald-300 flex items-center justify-center shrink-0 shadow-sm">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-emerald-700 font-mono-tabular">
                {isAr ? 'المحور الثاني · 02' : 'Pillar 02'}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-[#052E1C] mt-0.5">
                {isAr
                  ? 'الهيكل التنظيمي والحوكمة (Governance & RBAC)'
                  : 'Organizational Structure & RBAC Governance'}
              </h2>
              <p className="text-xs sm:text-sm text-[#052E1C]/70 mt-1 leading-relaxed">
                {isAr
                  ? 'فصل دقيق للصلاحيات بين الإدارة العليا، العمليات، والتسويق وفق مبدأ الحد الأدنى من الامتيازات (Least Privilege).'
                  : 'Strict separation of duties across Leadership, Operations, and Marketing using least-privilege RBAC.'}
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#F3EFE6] text-[#052E1C] flex items-center justify-center shrink-0">
            {expanded.governance ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {expanded.governance && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[#052E1C]/10 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {governanceRoles.map((role) => (
                <div
                  key={role.titleEn}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-3 ${role.accent}`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${role.iconWrap}`}
                    >
                      {role.icon}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-[#052E1C]/65">
                        {isAr ? role.badgeAr : role.badgeEn}
                      </span>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#052E1C] leading-snug">
                        {isAr ? role.titleAr : role.titleEn}
                      </h3>
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-[#052E1C]/85 leading-relaxed flex-1">
                    {(isAr ? role.dutiesAr : role.dutiesEn).map((d) => (
                      <li key={d} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2.5 border-t border-[#052E1C]/10 flex items-center gap-1.5 text-[11px] font-bold text-[#052E1C]/80">
                    <Lock className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    <span>{isAr ? role.boundaryAr : role.boundaryEn}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>

      {/* PILLAR 3: PLCC, CVP & Reverse-Division Margin Protection */}
      <article
        id="pillar-costs"
        className="bg-white border border-[#052E1C]/12 rounded-2xl shadow-xs overflow-hidden scroll-mt-28"
      >
        <button
          type="button"
          onClick={() => togglePillar('costs')}
          aria-expanded={expanded.costs}
          className="w-full p-5 sm:p-6 text-start flex items-center justify-between gap-4 hover:bg-[#FBF9F5]/80 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-700 font-mono-tabular">
                {isAr ? 'المحور الثالث · 03' : 'Pillar 03'}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-[#052E1C] mt-0.5">
                {isAr
                  ? 'دورة التكاليف المتكاملة (PLCC & CVP Analysis) والقسمة العكسية'
                  : 'Integrated Cost Lifecycle (PLCC & CVP) & Reverse-Division Pricing'}
              </h2>
              <p className="text-xs sm:text-sm text-[#052E1C]/70 mt-1 leading-relaxed">
                {isAr
                  ? 'تحليل دورة حياة التكاليف ونقطة التعادل، مع معادلة القسمة العكسية الدقيقة لحماية هامش الربح من تذبذب الأسعار.'
                  : 'Product Life Cycle Costing, break-even analysis, and reverse-division pricing to protect true margins.'}
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#F3EFE6] text-[#052E1C] flex items-center justify-center shrink-0">
            {expanded.costs ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {expanded.costs && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[#052E1C]/10 space-y-5">
            {/* PLCC 4 Phases */}
            <div>
              <div className="flex items-center gap-2 text-sm font-extrabold text-[#052E1C] mb-2.5">
                <Layers className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {isAr
                    ? 'مراحل دورة التكاليف (Product Life Cycle Costing)'
                    : 'Product Life Cycle Costing Stages'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {plccStages.map((st) => (
                  <div
                    key={st.phaseEn}
                    className="rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 p-3.5 space-y-1"
                  >
                    <div className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
                      {isAr ? st.phaseAr : st.phaseEn}
                    </div>
                    <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                      {isAr ? st.costAr : st.costEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* CVP Break-even Summary */}
            <div className="rounded-2xl bg-[#F3EFE6]/70 border border-[#052E1C]/12 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-extrabold text-emerald-800">
                  {isAr ? 'تحليل التكلفة - الحجم - الربح (CVP / نقطة التعادل)' : 'Cost-Volume-Profit (CVP Break-Even)'}
                </div>
                <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed">
                  {isAr
                    ? 'يُحسب حجم الاشتراكات والعمولات اللازم لتغطية التكاليف الثابتة بدقة عبر هامش المساهمة لكل شريك، ما يضمن معرفة متى يتحول المشروع إلى الربحية المستدامة.'
                    : 'Break-even volume is derived from fixed costs divided by contribution margin per partner, clarifying the exact path to sustainable profitability.'}
                </p>
              </div>
              <div
                dir="ltr"
                className="rounded-xl bg-[#052E1C] text-emerald-200 px-4 py-2.5 text-xs font-mono-tabular font-bold whitespace-nowrap shrink-0 text-center"
              >
                BEP = Fixed Costs ÷ (Price − Var. Cost)
              </div>
            </div>

            {/* Interactive Reverse-Division Pricing Simulator */}
            <div className="rounded-2xl deep-forest-surface text-white p-5 sm:p-6 space-y-4 border border-emerald-400/25">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/15">
                <div>
                  <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isAr
                        ? 'حاسبة تفاعلية · معادلة القسمة العكسية لحماية الهوامش'
                        : 'Interactive Simulator · Reverse-Division Margin Formula'}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
                    {isAr
                      ? 'لماذا نستخدم القسمة العكسية بدلاً من الضرب التقليدي؟'
                      : 'Why Reverse Division Protects True Margin'}
                  </h3>
                </div>
                <div
                  dir="ltr"
                  className="px-3.5 py-2 rounded-xl bg-white/10 border border-emerald-300/35 text-xs sm:text-sm font-mono-tabular font-extrabold text-emerald-200 whitespace-nowrap"
                >
                  P = C ÷ (1 − M%)
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 space-y-3">
                  <div>
                    <label
                      htmlFor="study-cost-input"
                      className="block text-xs font-bold text-emerald-200 mb-1"
                    >
                      {isAr ? 'التكلفة الكلية للوحدة / الخدمة ($)' : 'Total Unit / Service Cost ($)'}
                    </label>
                    <input
                      id="study-cost-input"
                      type="number"
                      min={1}
                      step={5}
                      value={unitCost}
                      onChange={(e) => setUnitCost(Number(e.target.value) || 1)}
                      className="w-full h-10 px-3 rounded-xl bg-[#042316] border border-white/25 text-white text-sm font-mono-tabular focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-200 mb-1">
                      <label htmlFor="study-margin-range">
                        {isAr ? 'هامش الربح الصافي المستهدف (%)' : 'Target True Margin (%)'}
                      </label>
                      <span className="font-mono-tabular text-amber-300">{reversePricing.safeMargin}%</span>
                    </div>
                    <input
                      id="study-margin-range"
                      type="range"
                      min={5}
                      max={60}
                      step={1}
                      value={reversePricing.safeMargin}
                      onChange={(e) => setTargetMarginPct(Number(e.target.value))}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-emerald-500/15 border border-emerald-300/45 p-4 space-y-1">
                    <div className="text-[11px] font-bold text-emerald-200">
                      {isAr ? 'السعر المحمي (القسمة العكسية)' : 'Protected Price (Reverse Division)'}
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-300 font-mono-tabular">
                      ${fmt(reversePricing.protectedPrice)}
                    </div>
                    <div className="text-[11px] text-white/80 font-mono-tabular">
                      {isAr
                        ? `الربح الحقيقي: $${fmt(reversePricing.protectedProfit)} (${reversePricing.safeMargin}%)`
                        : `True profit: $${fmt(reversePricing.protectedProfit)} (${reversePricing.safeMargin}%)`}
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/5 border border-orange-300/35 p-4 space-y-1">
                    <div className="text-[11px] font-bold text-orange-200">
                      {isAr ? 'الطريقة التقليدية (الضرب المباشر)' : 'Traditional Markup (Cost × 1+M%)'}
                    </div>
                    <div className="text-2xl font-extrabold text-orange-300 font-mono-tabular">
                      ${fmt(reversePricing.naivePrice)}
                    </div>
                    <div className="text-[11px] text-white/80 font-mono-tabular">
                      {isAr
                        ? `الهامش الفعلي فقط: ${fmt(reversePricing.naiveRealMarginPct, 1)}% · فرق: -$${fmt(reversePricing.erosionDiff)}`
                        : `Actual margin: ${fmt(reversePricing.naiveRealMarginPct, 1)}% · Gap: -$${fmt(reversePricing.erosionDiff)}`}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </article>

      {/* PILLAR 4: 3-Stage Verification & Deal Tickets */}
      <article
        id="pillar-quality"
        className="bg-white border border-[#052E1C]/12 rounded-2xl shadow-xs overflow-hidden scroll-mt-28"
      >
        <button
          type="button"
          onClick={() => togglePillar('quality')}
          aria-expanded={expanded.quality}
          className="w-full p-5 sm:p-6 text-start flex items-center justify-between gap-4 hover:bg-[#FBF9F5]/80 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-sky-700 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Ticket className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-sky-700 font-mono-tabular">
                {isAr ? 'المحور الرابع · 04' : 'Pillar 04'}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-[#052E1C] mt-0.5">
                {isAr
                  ? 'استراتيجية ضبط الجودة والوساطة (3-Stage Verification & Deal Tickets)'
                  : 'Quality Assurance & Brokerage (3-Stage Verification & Deal Tickets)'}
              </h2>
              <p className="text-xs sm:text-sm text-[#052E1C]/70 mt-1 leading-relaxed">
                {isAr
                  ? 'آلية صارمة للتحقق من الشركاء على ثلاث مراحل مع نظام تذاكر الصفقات المرجعية لحماية حقوق جميع الأطراف المالية.'
                  : 'A strict 3-stage partner vetting flow paired with reference-coded Deal Tickets to safeguard financial rights.'}
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#F3EFE6] text-[#052E1C] flex items-center justify-center shrink-0">
            {expanded.quality ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {expanded.quality && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[#052E1C]/10 space-y-5">
            {/* 3-Stage Verification Flow */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {[
                {
                  stage: '1',
                  tone: 'border-amber-300 bg-amber-50/70',
                  badge: 'bg-amber-600 text-white',
                  titleAr: 'المرحلة 1 · تسجيل (Registered)',
                  titleEn: 'Stage 1 · Registered',
                  descAr:
                    'يُدخِل موظف البيانات أو الإدارة طلب الشريك مع بيانات الموقع، النشاط، ورقم التواصل دون أي نشر عام.',
                  descEn:
                    'Staff or admin capture partner location, activity, and contact details without public exposure.',
                },
                {
                  stage: '2',
                  tone: 'border-sky-300 bg-sky-50/70',
                  badge: 'bg-sky-700 text-white',
                  titleAr: 'المرحلة 2 · توثيق (Verified)',
                  titleEn: 'Stage 2 · Verified',
                  descAr:
                    'تدقق الإدارة العليا الهوية والمصداقية، وتُثبّت نسبة العمولة السرية واسم المسوق وملاحظات CRM في سجل معزول.',
                  descEn:
                    'Super Admin verifies credibility and records confidential commission, marketer, and CRM notes privately.',
                },
                {
                  stage: '3',
                  tone: 'border-emerald-400 bg-emerald-50/75',
                  badge: 'gloss-emerald text-white',
                  titleAr: 'المرحلة 3 · اعتماد نهائي (Approved)',
                  titleEn: 'Stage 3 · Approved',
                  descAr:
                    'إصدار رمز شريك رسمي فريد (ELSO-001) ونشر الملف المعتمد على الخريطة الوطنية والدليل العام بأمان.',
                  descEn:
                    'Issue unique partner code (ELSO-001) and publish the vetted profile to the public directory & map.',
                },
              ].map((st) => (
                <div key={st.stage} className={`rounded-2xl border p-4 space-y-2 ${st.tone}`}>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold font-mono-tabular ${st.badge}`}>
                    {isAr ? `المرحلة ${st.stage}` : `Step ${st.stage}`}
                  </span>
                  <h3 className="text-sm font-extrabold text-[#052E1C]">
                    {isAr ? st.titleAr : st.titleEn}
                  </h3>
                  <p className="text-xs text-[#052E1C]/80 leading-relaxed">
                    {isAr ? st.descAr : st.descEn}
                  </p>
                </div>
              ))}
            </div>

            {/* Deal Tickets Architecture */}
            <div className="rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/12 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#052E1C]">
                  <BarChart3 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    {isAr
                      ? 'نظام تذاكر الصفقات المرجعية (Deal Tickets)'
                      : 'Reference-Coded Deal Tickets Architecture'}
                  </span>
                </div>
                <span
                  dir="ltr"
                  className="px-2.5 py-1 rounded-lg bg-[#052E1C] text-emerald-300 text-xs font-mono-tabular font-bold"
                >
                  #ELSO-2026-001
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed">
                {isAr
                  ? 'كل إحالة لمزرعة أو صفقة منظومة طاقة شمسية أو طلب سوقي تحصل على رقم تذكرة تسلسلي فريد يُوثّق المراحل الأربع: (جديد ← مُحال للشريك المعتمد ← متعاقد ← عمولة محصّلة ومرحّلة للمالية)، مما يمنع تسرب العمولات ويضمن شفافية الحقوق بين المزارع والمنصة والشركة المنفذة.'
                  : 'Every solar referral or brokerage request receives a unique sequential ticket progressing through 4 auditable statuses (New → Referred → Contracted → Commission Collected & Posted), preventing commission leakage and protecting all parties.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                {(isAr
                  ? ['1. تذكرة جديدة', '2. إحالة موثّقة', '3. عقد موقّع', '4. تحصيل وترحيل مالي']
                  : ['1. New Ticket', '2. Verified Referral', '3. Signed Contract', '4. Collected & Posted']
                ).map((step, i) => (
                  <React.Fragment key={step}>
                    <span className="px-3 py-1.5 rounded-lg bg-white border border-[#052E1C]/15 text-[#052E1C]">
                      {step}
                    </span>
                    {i < 3 && (
                      <span className="text-emerald-700 font-extrabold" aria-hidden="true">
                        {isAr ? '←' : '→'}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        )}
      </article>

      {/* PILLAR 5: 4-Week Agile Sprint Roadmap */}
      <article
        id="pillar-roadmap"
        className="bg-white border border-[#052E1C]/12 rounded-2xl shadow-xs overflow-hidden scroll-mt-28"
      >
        <button
          type="button"
          onClick={() => togglePillar('roadmap')}
          aria-expanded={expanded.roadmap}
          className="w-full p-5 sm:p-6 text-start flex items-center justify-between gap-4 hover:bg-[#FBF9F5]/80 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-emerald-700 font-mono-tabular">
                {isAr ? 'المحور الخامس · 05' : 'Pillar 05'}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-[#052E1C] mt-0.5">
                {isAr
                  ? 'خارطة التنفيذ الرشيقة لأول 4 أسابيع (4-Week Agile Sprint Roadmap)'
                  : 'First 4-Week Agile Sprint Roadmap'}
              </h2>
              <p className="text-xs sm:text-sm text-[#052E1C]/70 mt-1 leading-relaxed">
                {isAr
                  ? 'خطة تنفيذية أسبوعية واضحة من التأسيس والحوكمة حتى القياس المالي والتوسع عبر المحافظات مع مؤشر نجاح محدد لكل أسبوع.'
                  : 'Weekly execution plan from governance setup to financial analytics and expansion, with explicit KPIs per Sprint.'}
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-xl bg-[#F3EFE6] text-[#052E1C] flex items-center justify-center shrink-0">
            {expanded.roadmap ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {expanded.roadmap && (
          <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-[#052E1C]/10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {roadmapWeeks.map((w) => (
                <div
                  key={w.sprintEn}
                  className="rounded-2xl bg-[#FBF9F5] border border-[#052E1C]/12 p-4 sm:p-5 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`px-3 py-1 rounded-lg text-xs font-extrabold ${w.badgeClass}`}>
                      {isAr ? w.weekAr : w.weekEn}
                    </span>
                    <span className="text-xs font-bold text-[#052E1C]/70">
                      {isAr ? w.sprintAr : w.sprintEn}
                    </span>
                  </div>

                  <ul className="space-y-2 text-xs sm:text-sm text-[#052E1C]/85 leading-relaxed flex-1">
                    {(isAr ? w.tasksAr : w.tasksEn).map((task) => (
                      <li key={task} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{task}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2.5 border-t border-[#052E1C]/10 text-xs font-extrabold text-emerald-800 flex items-start gap-1.5">
                    <Target className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{isAr ? w.kpiAr : w.kpiEn}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </article>
    </section>
  );
};
