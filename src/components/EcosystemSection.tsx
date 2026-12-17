import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Sprout,
  Stethoscope,
  Droplets,
  MapPin,
  Plus,
  CheckCircle2,
  Clock,
  XCircle,
  MessageSquare,
  Sun,
  Zap,
  Gauge,
} from 'lucide-react';
import {
  AdvisoryRecord,
  ApprovedRoleRecord,
  DailyClimatePoint,
  EntityType,
  GovernorateInfo,
  IrrigationSystem,
  Language,
  PredictiveRecommendation,
  RegistrationRecord,
  SeasonType,
} from '../types';
import {
  CROP_LABELS,
  SEASON_LABELS,
  SYRIA_GOVERNORATES,
  getGovernorateById,
  latLngToSvg,
  svgToLatLng,
} from '../data/syriaData';
import {
  OperationType,
  clampSyriaLatLng,
  db,
  handleFirestoreError,
  sanitizeText,
} from '../firebase';
import { ELSO_CLIMATE_2021_2025 } from '../data/elsoDataset';
import { fetchGovernorateForecast } from '../services/climateService';

const CROP_KC_MAP: Record<string, number> = {
  citrus: 0.7,
  olives: 0.65,
  wheat: 0.85,
  cotton: 0.95,
  vegetables: 1.0,
};

const IRRIGATION_EFFICIENCY_MAP: Record<IrrigationSystem, number> = {
  solar_pump: 0.9,
  drip: 0.9,
  sprinkler: 0.75,
  surface: 0.6,
  advisory: 0.9,
};

interface EcosystemSectionProps {
  lang: Language;
  user: User | null;
  isSuperAdmin: boolean;
  approvedRole: ApprovedRoleRecord | null;
  selectedGov: GovernorateInfo;
  todayClimate: DailyClimatePoint | undefined;
  recommendation: PredictiveRecommendation;
  myRegistrations: RegistrationRecord[];
  advisories: AdvisoryRecord[];
  initialPortalGovId?: string;
  onRequireSignIn: () => void;
  onOpenChatTopic: (topic: 'agronomy' | 'support', subject: string, targetUid?: string) => void;
  embedded?: boolean;
}

export const EcosystemSection: React.FC<EcosystemSectionProps> = ({
  lang,
  user,
  isSuperAdmin,
  approvedRole,
  selectedGov,
  todayClimate,
  recommendation,
  myRegistrations,
  advisories,
  initialPortalGovId,
  onRequireSignIn,
  onOpenChatTopic,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<'farmer' | 'pharmacy'>('farmer');

  // Registration Form State
  const [entityType, setEntityType] = useState<EntityType>('farmer');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [governorateId, setGovernorateId] = useState(selectedGov.id);
  const [localityAddress, setLocalityAddress] = useState('');
  const [cropOrSpecialty, setCropOrSpecialty] = useState('olives');
  const [season, setSeason] = useState<SeasonType>('all');
  const [areaDunams, setAreaDunams] = useState('25');
  const [irrigationSystem, setIrrigationSystem] = useState<IrrigationSystem>('solar_pump');
  const [wellDepth, setWellDepth] = useState('40');
  const [et0ByGov, setEt0ByGov] = useState<Record<string, number>>({});
  const [lat, setLat] = useState(selectedGov.lat);
  const [lng, setLng] = useState(selectedGov.lng);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Pharmacy Advisory Form State
  const [advCategory, setAdvCategory] = useState<'preventive' | 'supply'>('preventive');
  const [advCrop, setAdvCrop] = useState('olives');
  const [advTitleAr, setAdvTitleAr] = useState('');
  const [advTitleEn, setAdvTitleEn] = useState('');
  const [advBodyAr, setAdvBodyAr] = useState('');
  const [advBodyEn, setAdvBodyEn] = useState('');
  const [advHumidity, setAdvHumidity] = useState('70');
  const [advPrice, setAdvPrice] = useState('');
  const [advSubmitting, setAdvSubmitting] = useState(false);

  useEffect(() => {
    if (initialPortalGovId) {
      const gov = getGovernorateById(initialPortalGovId);
      setGovernorateId(gov.id);
      setLat(gov.lat);
      setLng(gov.lng);
    }
  }, [initialPortalGovId]);

  useEffect(() => {
    if (governorateId === selectedGov.id && todayClimate?.et0Mm) {
      return;
    }
    if (et0ByGov[governorateId] !== undefined) {
      return;
    }
    let cancelled = false;
    const gov = getGovernorateById(governorateId);
    fetchGovernorateForecast(gov)
      .then((res) => {
        if (cancelled) return;
        const firstEt0 = res.days[0]?.et0Mm;
        if (typeof firstEt0 === 'number' && Number.isFinite(firstEt0)) {
          setEt0ByGov((prev) => ({ ...prev, [governorateId]: firstEt0 }));
        }
      })
      .catch(() => {
        // Fallback ET0 baseline remains active
      });
    return () => {
      cancelled = true;
    };
  }, [governorateId, selectedGov.id, todayClimate?.et0Mm, et0ByGov]);

  const handleGovChange = (newGovId: string) => {
    setGovernorateId(newGovId);
    const g = getGovernorateById(newGovId);
    setLat(g.lat);
    setLng(g.lng);
  };

  const handleMiniMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 800;
    const y = ((e.clientY - rect.top) / rect.height) * 580;
    const coords = svgToLatLng(x, y);
    setLat(coords.lat);
    setLng(coords.lng);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    setFeedback(null);
    setSubmitting(true);
    const coords = clampSyriaLatLng(lat, lng);
    const path = 'registrations';
    try {
      await addDoc(collection(db, path), {
        ownerUid: user.uid,
        ownerEmail: sanitizeText(user.email || 'user@syria-agri.local', 160),
        entityType,
        fullName: sanitizeText(fullName, 120),
        phone: sanitizeText(phone, 32),
        governorateId: sanitizeText(governorateId, 40),
        localityAddress: sanitizeText(localityAddress, 200),
        cropOrSpecialty: sanitizeText(cropOrSpecialty, 80),
        season,
        areaDunams: Math.max(0, Math.min(100000, Number(areaDunams) || 0)),
        irrigationSystem: entityType === 'pharmacy' ? 'advisory' : irrigationSystem,
        lat: coords.lat,
        lng: coords.lng,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFullName('');
      setPhone('');
      setLocalityAddress('');
      setFeedback({
        type: 'ok',
        msg: isAr
          ? 'تم إرسال طلب التسجيل بنجاح! سيظهر موقعك على الخريطة تلقائياً فور اعتماده من المشرفة العليا.'
          : 'Registration submitted! Your pin will appear automatically on the Syria map once approved by Super Admin.',
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        msg: isAr ? 'تعذر إرسال الطلب، يرجى التحقق من الحقول.' : 'Failed to submit registration.',
      });
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishAdvisory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    setAdvSubmitting(true);
    const path = 'advisories';
    try {
      await addDoc(collection(db, path), {
        authorUid: user.uid,
        authorName: sanitizeText(approvedRole?.displayName || user.displayName || 'Agronomist', 120),
        governorateId: sanitizeText(governorateId, 40),
        category: advCategory,
        crop: sanitizeText(advCrop, 60),
        titleAr: sanitizeText(advTitleAr || advTitleEn, 160),
        titleEn: sanitizeText(advTitleEn || advTitleAr, 160),
        bodyAr: sanitizeText(advBodyAr || advBodyEn, 1000),
        bodyEn: sanitizeText(advBodyEn || advBodyAr, 1000),
        humidityThreshold: Math.max(0, Math.min(100, Number(advHumidity) || 65)),
        supplyPrice: sanitizeText(advPrice || '-', 60),
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setAdvTitleAr('');
      setAdvTitleEn('');
      setAdvBodyAr('');
      setAdvBodyEn('');
      setAdvPrice('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setAdvSubmitting(false);
    }
  };

  const handleWithdrawPending = async (regId: string) => {
    const path = `registrations/${regId}`;
    try {
      await updateDoc(doc(db, 'registrations', regId), {
        localityAddress: isAr ? 'تم التحديث' : 'Updated',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const canPublishAdvisory =
    isSuperAdmin || approvedRole?.role === 'pharmacy';

  const currentHumidity = todayClimate?.humidity ?? selectedGov.baseHumidity;
  const pinPos = latLngToSvg(lat, lng);

  const formGov = getGovernorateById(governorateId);
  const elsoGovClimate =
    ELSO_CLIMATE_2021_2025[governorateId] || ELSO_CLIMATE_2021_2025.damascus;
  const psh = elsoGovClimate?.avgPeakSunHours ?? formGov.baseSolarKwh;
  const activeEt0 =
    governorateId === selectedGov.id && todayClimate?.et0Mm
      ? todayClimate.et0Mm
      : et0ByGov[governorateId] ??
        Number(Math.max(1.5, 1.5 + (psh - 3.5) * 0.72).toFixed(2));
  const kc = CROP_KC_MAP[cropOrSpecialty] ?? 0.8;
  const irrigationEff = IRRIGATION_EFFICIENCY_MAP[irrigationSystem] ?? 0.9;
  const areaDunamsNum = Math.max(0, Math.min(100000, Number(areaDunams) || 0));
  const wellDepthNum = Math.max(0, Math.min(1000, Number(wellDepth) || 0));
  const areaM2 = areaDunamsNum * 1000;
  const dailyWaterM3 = Number(
    ((areaM2 * (activeEt0 / 1000) * kc) / irrigationEff).toFixed(2)
  );
  const dailyEnergyKwh = Number(
    ((2.725 * dailyWaterM3 * wellDepthNum) / (0.55 * 1000)).toFixed(2)
  );
  const panelCount550W =
    dailyEnergyKwh > 0 && psh > 0
      ? Math.max(1, Math.ceil(dailyEnergyKwh / (psh * 0.55)))
      : 0;
  const mountingAreaM2 = Number((panelCount550W * 2.58 * 1.5).toFixed(1));
  const arrayKwp = Number((panelCount550W * 0.55).toFixed(2));

  return (
    <section
      id="ecosystem-section"
      className={
        embedded
          ? 'bg-[#F3EFE6]/55 border border-[#052E1C]/12 rounded-2xl p-5 sm:p-6 shadow-xs'
          : 'py-10 lg:py-14 bg-[#F3EFE6]/55 border-y border-[#052E1C]/10'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Header & Role Segmented Switch */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-bold text-emerald-700 mb-1">
              {isAr ? 'البيئة المتكاملة وفرز الأدوار' : 'Integrated Agricultural Ecosystem & RBAC'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#052E1C] text-balance">
              {isAr
                ? 'بوابة المزارعين والصيدلية الزراعية والمهندسين'
                : 'Farmers Portal & Agricultural Pharmacy Network'}
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-[#052E1C]/10 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setActiveTab('farmer')}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'farmer'
                  ? 'gloss-emerald text-white shadow-sm'
                  : 'text-[#052E1C]/75 hover:text-[#052E1C]'
              }`}
            >
              <Sprout className="w-4 h-4" />
              <span>{isAr ? 'بوابة المزارعين' : 'Farmers Portal'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pharmacy')}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'pharmacy'
                  ? 'gloss-emerald text-white shadow-sm'
                  : 'text-[#052E1C]/75 hover:text-[#052E1C]'
              }`}
            >
              <Stethoscope className="w-4 h-4" />
              <span>{isAr ? 'الصيدلية الزراعية والمهندسون' : 'Agri Pharmacy & Engineers'}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: FARMERS PORTAL & ENTITY REGISTRATION */}
        {activeTab === 'farmer' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Registration Form */}
            <form
              onSubmit={handleRegisterSubmit}
              className="lg:col-span-7 bg-white border border-[#052E1C]/10 rounded-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#052E1C]/10 pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#052E1C]">
                    {isAr
                      ? 'تسجيل مزارع أو صيدلية زراعية على الخريطة الوطنية'
                      : 'Register Farmer or Agricultural Pharmacy on National Map'}
                  </h3>
                  <p className="text-xs text-[#052E1C]/65 mt-0.5">
                    {isAr
                      ? 'بعد الاعتماد من المشرفة العليا، يظهر الموقع الجغرافي والمحصول تلقائياً على خريطة سوريا.'
                      : 'Upon Super Admin approval, your location, address, and crop appear automatically on the Syria map.'}
                  </p>
                </div>

                {/* Role Selector */}
                <div className="flex items-center gap-1 p-1 bg-[#FBF9F5] rounded-lg border border-[#052E1C]/10">
                  <button
                    type="button"
                    onClick={() => setEntityType('farmer')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                      entityType === 'farmer' ? 'bg-[#052E1C] text-white' : 'text-[#052E1C]/70'
                    }`}
                  >
                    {isAr ? 'مزارع' : 'Farmer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntityType('pharmacy')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                      entityType === 'pharmacy' ? 'bg-[#052E1C] text-white' : 'text-[#052E1C]/70'
                    }`}
                  >
                    {isAr ? 'صيدلية زراعية / مهندس' : 'Agri Pharmacy'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {entityType === 'farmer'
                      ? isAr
                        ? 'اسم المزارع أو المزرعة'
                        : 'Farmer / Farm Name'
                      : isAr
                        ? 'اسم الصيدلية الزراعية / المهندس'
                        : 'Pharmacy / Engineer Name'}
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={isAr ? 'مثال: مزرعة الساحل للزيتون' : 'e.g. Coastal Olive Farm'}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {isAr ? 'رقم الهاتف (سري للإدارة فقط)' : 'Phone Number (Private to Admin)'}
                  </label>
                  <input
                    required
                    minLength={6}
                    maxLength={32}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {isAr ? 'المحافظة' : 'Governorate'}
                  </label>
                  <select
                    value={governorateId}
                    onChange={(e) => handleGovChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                  >
                    {SYRIA_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isAr ? g.nameAr : g.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {isAr ? 'العنوان / المنطقة / القرية' : 'Locality / Village / Street'}
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={200}
                    value={localityAddress}
                    onChange={(e) => setLocalityAddress(e.target.value)}
                    placeholder={isAr ? 'مثال: جبلة - سهل عكار' : 'e.g. Jableh - Akkar Plain'}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {entityType === 'farmer'
                      ? isAr
                        ? 'المحصول الرئيسي'
                        : 'Primary Crop'
                      : isAr
                        ? 'التخصص الزراعي'
                        : 'Agronomy Specialty'}
                  </label>
                  {entityType === 'farmer' ? (
                    <select
                      value={cropOrSpecialty}
                      onChange={(e) => setCropOrSpecialty(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                    >
                      {Object.entries(CROP_LABELS).map(([key, val]) => (
                        <option key={key} value={key}>
                          {isAr ? val.ar : val.en}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      maxLength={80}
                      value={cropOrSpecialty}
                      onChange={(e) => setCropOrSpecialty(e.target.value)}
                      placeholder={
                        isAr ? 'وقاية نباتية وأسمدة حيوية' : 'Plant Protection & Bio-Nutrients'
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {isAr ? 'الموسم الزراعي' : 'Season'}
                  </label>
                  <select
                    value={season}
                    onChange={(e) => setSeason(e.target.value as SeasonType)}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                  >
                    {Object.entries(SEASON_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {isAr ? v.ar : v.en}
                      </option>
                    ))}
                  </select>
                </div>

                {entityType === 'farmer' && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr ? 'المساحة المزروعة (دونم)' : 'Cultivated Area (Dunams)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        value={areaDunams}
                        onChange={(e) => setAreaDunams(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr ? 'نظام الري والطاقة' : 'Irrigation & Energy System'}
                      </label>
                      <select
                        value={irrigationSystem}
                        onChange={(e) => setIrrigationSystem(e.target.value as IrrigationSystem)}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                      >
                        <option value="solar_pump">
                          {isAr ? 'ري بالتنقيط + مضخة شمسية' : 'Drip + Solar Pump'}
                        </option>
                        <option value="drip">{isAr ? 'ري بالتنقيط' : 'Drip Irrigation'}</option>
                        <option value="sprinkler">{isAr ? 'ري بالرش' : 'Sprinkler'}</option>
                        <option value="surface">{isAr ? 'ري سطحي' : 'Surface Irrigation'}</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr
                          ? 'عمق البئر / الرفع الهيدروليكي بالمتر'
                          : 'Well Depth / Hydraulic Head (m)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1000}
                        step="1"
                        value={wellDepth}
                        onChange={(e) => setWellDepth(e.target.value)}
                        placeholder="40"
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </>
                )}
              </div>

              {entityType === 'farmer' && (
                <div
                  aria-label={
                    isAr
                      ? 'التقدير الذكي للاحتياج المائي والشمسي (ELSO Smart Estimator)'
                      : 'ELSO Smart Water & Solar Estimator'
                  }
                  className="p-4 rounded-xl bg-[#FBF9F5] border border-emerald-700/20 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#052E1C]/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
                        <Gauge className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h4 className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
                          {isAr
                            ? 'التقدير الذكي للاحتياج المائي والشمسي (ELSO Smart Estimator)'
                            : 'ELSO Smart Water & Solar Estimator'}
                        </h4>
                        <p className="text-[11px] text-[#052E1C]/65">
                          {isAr
                            ? `${formGov.nameAr} · حساب فوري بناءً على المساحة والمحصول ونظام الري وعمق البئر`
                            : `${formGov.nameEn} · Live sizing from area, crop Kc, irrigation & well head`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] font-mono-tabular font-bold text-[#052E1C]/80 bg-white px-2.5 py-1 rounded-lg border border-[#052E1C]/10">
                      <span>ET₀: {activeEt0.toFixed(2)} mm</span>
                      <span aria-hidden="true">·</span>
                      <span>PSH: {psh.toFixed(2)} h</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-lg bg-white border border-[#052E1C]/10">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 mb-1">
                        <Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr ? 'الاحتياج المائي اليومي' : 'Daily Water Need'}
                        </span>
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                        {dailyWaterM3}{' '}
                        <span className="text-xs font-bold text-[#052E1C]/70">
                          {isAr ? 'م³/يوم' : 'm³/day'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#052E1C]/60 mt-0.5 font-mono-tabular">
                        {isAr
                          ? `Kc ${kc.toFixed(2)} · كفاءة الري ${Math.round(irrigationEff * 100)}%`
                          : `Kc ${kc.toFixed(2)} · Eff. ${Math.round(irrigationEff * 100)}%`}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-[#052E1C]/10">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 mb-1">
                        <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr ? 'الطاقة الكهربائية اليومية' : 'Daily Electrical Energy'}
                        </span>
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                        {dailyEnergyKwh}{' '}
                        <span className="text-xs font-bold text-[#052E1C]/70">
                          {isAr ? 'kWh/يوم' : 'kWh/day'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#052E1C]/60 mt-0.5 font-mono-tabular">
                        {isAr
                          ? `رفع ${wellDepthNum} م · كفاءة الضخ 55%`
                          : `Head ${wellDepthNum} m · Pump eff. 55%`}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-[#052E1C]/10">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 mb-1">
                        <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr ? 'الألواح المطلوبة (550W)' : 'Solar Panels (550W)'}
                        </span>
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                        {panelCount550W}{' '}
                        <span className="text-xs font-bold text-[#052E1C]/70">
                          {isAr ? 'لوح' : 'panels'}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 ms-1.5">
                          ({mountingAreaM2} {isAr ? 'م²' : 'm²'})
                        </span>
                      </div>
                      <div className="text-[10px] text-[#052E1C]/60 mt-0.5 font-mono-tabular">
                        {isAr
                          ? `القدرة ${arrayKwp} kWp · مساحة التركيب`
                          : `${arrayKwp} kWp · Mounting area`}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive Mini Coordinate Picker on Syria Map */}
              <div className="p-4 rounded-xl bg-[#052E1C] text-white">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                  <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {isAr
                      ? 'انقر على الخريطة لتحديد الموقع الجغرافي الدقيق'
                      : 'Click map to pinpoint exact coordinates'}
                  </span>
                  <span className="font-mono-tabular text-white/80">
                    {lat.toFixed(4)}°N, {lng.toFixed(4)}°E
                  </span>
                </div>
                <div className="w-full h-40 bg-[#042316] rounded-lg overflow-hidden border border-emerald-500/20">
                  <svg
                    viewBox="0 0 800 580"
                    onClick={handleMiniMapClick}
                    className="w-full h-full cursor-crosshair"
                  >
                    {SYRIA_GOVERNORATES.map((g) => (
                      <path
                        key={g.id}
                        d={g.svgPath}
                        fill={g.id === governorateId ? '#10B981' : '#0B3B24'}
                        fillOpacity={g.id === governorateId ? 0.75 : 0.55}
                        stroke="#6EE7B7"
                        strokeWidth="1.2"
                      />
                    ))}
                    <circle
                      cx={pinPos.x}
                      cy={pinPos.y}
                      r="11"
                      fill="#F59E0B"
                      stroke="#FBF9F5"
                      strokeWidth="3"
                    />
                  </svg>
                </div>
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-600/30'
                      : 'bg-red-50 text-red-900 border border-red-300'
                  }`}
                >
                  {feedback.msg}
                </div>
              )}

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-[#052E1C]/60">
                  {user
                    ? `${isAr ? 'مسجل كـ' : 'Signed in as'} ${user.email}`
                    : isAr
                      ? 'يتطلب تسجيل الدخول بحساب Google لإرسال الطلب'
                      : 'Requires Google Sign-In to submit'}
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-lg gloss-emerald text-white text-sm font-bold hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {submitting
                    ? isAr
                      ? 'جاري الإرسال...'
                      : 'Submitting...'
                    : user
                      ? isAr
                        ? 'إرسال للاعتماد'
                        : 'Submit for Approval'
                      : isAr
                        ? 'تسجيل الدخول وإرسال'
                        : 'Sign In & Submit'}
                </button>
              </div>
            </form>

            {/* Right Column: Farmer Climate Recommendations & My Submissions */}
            <div className="lg:col-span-5 space-y-5">
              {/* Tailored Climate Card */}
              <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                    <Droplets className="w-4 h-4" />
                    {isAr
                      ? `توصية الري والطاقة · ${selectedGov.nameAr}`
                      : `Solar & Irrigation Advice · ${selectedGov.nameEn}`}
                  </span>
                  <span className="text-xs font-mono-tabular text-[#052E1C]/60">
                    {todayClimate ? `${todayClimate.solarKwh} kWh/m²` : ''}
                  </span>
                </div>
                <p className="text-sm font-bold text-[#052E1C] mb-1.5">
                  {isAr ? recommendation.solarWindowAr : recommendation.solarWindowEn}
                </p>
                <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                  {isAr ? recommendation.irrigationActionAr : recommendation.irrigationActionEn}
                </p>
              </div>

              {/* User's Registrations & Status */}
              <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-6">
                <h4 className="text-base font-extrabold text-[#052E1C] mb-3">
                  {isAr ? 'طلباتي وسجل الاعتماد' : 'My Registration Applications'}
                </h4>
                {!user ? (
                  <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/75 flex items-center justify-between gap-3">
                    <span>
                      {isAr
                        ? 'سجّل الدخول لعرض حالة طلبات مزرعتك أو صيدليتك.'
                        : 'Sign in to track your farm or pharmacy approval status.'}
                    </span>
                    <button
                      type="button"
                      onClick={onRequireSignIn}
                      className="px-3 py-1.5 rounded-lg bg-[#052E1C] text-white font-bold whitespace-nowrap cursor-pointer"
                    >
                      {isAr ? 'دخول' : 'Sign In'}
                    </button>
                  </div>
                ) : myRegistrations.length === 0 ? (
                  <p className="text-xs text-[#052E1C]/65">
                    {isAr
                      ? 'لم تقم بتقديم أي طلب تسجيل بعد. استخدم النموذج المجاور للتسجيل.'
                      : 'No registrations yet. Use the adjacent form to register.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {myRegistrations.map((reg) => {
                      const g = getGovernorateById(reg.governorateId);
                      return (
                        <div
                          key={reg.id}
                          className="p-3.5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#052E1C]">
                              {reg.fullName}
                            </span>
                            <span className="flex items-center gap-1 text-xs font-bold">
                              {reg.status === 'approved' ? (
                                <span className="text-emerald-700 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {isAr ? 'معتمد على الخريطة' : 'Approved'}
                                </span>
                              ) : reg.status === 'rejected' ? (
                                <span className="text-red-700 flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" />
                                  {isAr ? 'مرفوض' : 'Rejected'}
                                </span>
                              ) : (
                                <span className="text-amber-700 flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {isAr ? 'بانتظار الاعتماد' : 'Pending'}
                                </span>
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-[#052E1C]/70 mt-1">
                            {isAr ? g.nameAr : g.nameEn} · {reg.localityAddress} ·{' '}
                            {reg.cropOrSpecialty}
                          </p>
                          {reg.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => void handleWithdrawPending(reg.id)}
                              className="sr-only"
                            >
                              update
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AGRICULTURAL PHARMACY & ENGINEERS */}
        {activeTab === 'pharmacy' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Showcase & Advisories List */}
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white border border-[#052E1C]/10 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-5 min-h-[200px]">
                  <img
                    src="/src/assets/images/supply_agri_pharmacy_1796989865794.jpg"
                    alt={
                      isAr
                        ? 'مختبر الصيدلية الزراعية وفحص الأوراق والتربة'
                        : 'Agricultural pharmacy laboratory and plant protection diagnostics'
                    }
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 p-6 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-bold text-emerald-700 mb-1">
                      {isAr
                        ? `الربط المناخي المباشر · رطوبة ${selectedGov.nameAr}: ${currentHumidity}%`
                        : `Live Weather Link · ${selectedGov.nameEn} RH: ${currentHumidity}%`}
                    </div>
                    <h3 className="text-xl font-extrabold text-[#052E1C]">
                      {isAr
                        ? 'الاستشارات الوقائية والمستلزمات الزراعية'
                        : 'Preventive Agronomy & Certified Supplies'}
                    </h3>
                    <p className="mt-2 text-xs sm:text-sm text-[#052E1C]/75 leading-relaxed">
                      {isAr
                        ? 'توصيات وقائية محدثة مرتبطة بنسبة الرطوبة النسبية والطقس لتقليل الأمراض الفطرية وحماية المحاصيل.'
                        : 'Preventive treatment protocols dynamically triggered by governorate relative humidity and weather.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenChatTopic(
                        'agronomy',
                        isAr
                          ? `استشارة وقاية نباتية - ${selectedGov.nameAr}`
                          : `Agronomy Consultation - ${selectedGov.nameEn}`
                      )
                    }
                    className="mt-4 self-start px-4 py-2 rounded-lg gloss-emerald text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{isAr ? 'استشر مهندساً زراعياً الآن' : 'Consult Agronomist Now'}</span>
                  </button>
                </div>
              </div>

              {/* Published Advisories & Supplies */}
              <div className="bg-white border border-[#052E1C]/10 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h4 className="text-base font-extrabold text-[#052E1C]">
                    {isAr
                      ? 'النشرات الوقائية ومستلزمات الصيدليات المعتمدة'
                      : 'Published Preventive Advisories & Supplies'}
                  </h4>
                  <span className="text-xs font-mono-tabular text-[#052E1C]/60">
                    {advisories.length}
                  </span>
                </div>

                {advisories.length === 0 ? (
                  <div className="p-5 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/70">
                    {isAr
                      ? 'لا توجد نشرات وقائية منشورة حالياً. يمكن للصيدليات الزراعية المعتمدة أو المشرفة العليا نشر النشرات والمستلزمات من النموذج المجاور.'
                      : 'No advisories published yet. Approved agricultural pharmacies or Super Admin can publish weather-linked advisories here.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {advisories.map((adv) => {
                      const g = getGovernorateById(adv.governorateId);
                      const triggered = currentHumidity >= adv.humidityThreshold;
                      return (
                        <div
                          key={adv.id}
                          className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-1">
                            <span className="font-bold text-emerald-800">
                              {adv.category === 'preventive'
                                ? isAr
                                  ? 'نشرة وقائية'
                                  : 'Preventive Advisory'
                                : isAr
                                  ? 'مستلزم زراعي'
                                  : 'Agricultural Supply'}
                              {' · '}
                              {isAr ? g.nameAr : g.nameEn}
                            </span>
                            <span
                              className={`font-mono-tabular font-semibold ${
                                triggered ? 'text-amber-700' : 'text-[#052E1C]/60'
                              }`}
                            >
                              {adv.category === 'preventive'
                                ? isAr
                                  ? `عتبة الرطوبة: ≥ ${adv.humidityThreshold}%`
                                  : `RH Trigger: ≥ ${adv.humidityThreshold}%`
                                : adv.supplyPrice}
                            </span>
                          </div>
                          <h5 className="text-sm font-extrabold text-[#052E1C]">
                            {isAr ? adv.titleAr : adv.titleEn}
                          </h5>
                          <p className="text-xs text-[#052E1C]/75 mt-1 leading-relaxed">
                            {isAr ? adv.bodyAr : adv.bodyEn}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#052E1C]/60">
                            <span>{adv.authorName}</span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenChatTopic(
                                  'agronomy',
                                  isAr ? adv.titleAr : adv.titleEn,
                                  adv.authorUid
                                )
                              }
                              className="text-emerald-700 font-bold hover:underline cursor-pointer"
                            >
                              {isAr ? 'تواصل مع الصيدلية' : 'Message Pharmacy'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Publish Advisory Form (Approved Pharmacies & Super Admin) */}
            <div className="lg:col-span-5 bg-white border border-[#052E1C]/10 rounded-2xl p-6">
              <h4 className="text-base font-extrabold text-[#052E1C] mb-1">
                {isAr
                  ? 'نشر استشارة وقائية أو مستلزم زراعي'
                  : 'Publish Preventive Advisory or Supply'}
              </h4>
              <p className="text-xs text-[#052E1C]/65 mb-4">
                {isAr
                  ? 'متاح للصيدليات الزراعية والمهندسين المعتمدين والمشرفة العليا.'
                  : 'Available for approved agricultural pharmacies, engineers, and Super Admin.'}
              </p>

              {canPublishAdvisory ? (
                <form onSubmit={handlePublishAdvisory} className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={advCategory}
                      onChange={(e) => setAdvCategory(e.target.value as 'preventive' | 'supply')}
                      className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold"
                    >
                      <option value="preventive">
                        {isAr ? 'استشارة وقائية مناخية' : 'Preventive Advisory'}
                      </option>
                      <option value="supply">
                        {isAr ? 'مستلزم زراعي' : 'Agri Supply'}
                      </option>
                    </select>
                    <input
                      value={advCrop}
                      onChange={(e) => setAdvCrop(e.target.value)}
                      placeholder={isAr ? 'المحصول المستهدف' : 'Target Crop'}
                      className="h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs"
                    />
                  </div>

                  <input
                    required
                    minLength={3}
                    maxLength={160}
                    value={advTitleAr}
                    onChange={(e) => setAdvTitleAr(e.target.value)}
                    placeholder={isAr ? 'العنوان بالعربية' : 'Title (Arabic)'}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
                  />
                  <input
                    maxLength={160}
                    value={advTitleEn}
                    onChange={(e) => setAdvTitleEn(e.target.value)}
                    placeholder={isAr ? 'العنوان بالإنجليزية (اختياري)' : 'Title (English)'}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
                  />
                  <textarea
                    required
                    minLength={5}
                    maxLength={1000}
                    rows={3}
                    value={advBodyAr}
                    onChange={(e) => setAdvBodyAr(e.target.value)}
                    placeholder={
                      isAr ? 'التفاصيل والتوصية الوقائية بالعربية...' : 'Protocol details (Arabic)...'
                    }
                    className="w-full p-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#052E1C]/70 mb-1">
                        {isAr ? 'عتبة الرطوبة (%)' : 'Humidity Trigger (%)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={advHumidity}
                        onChange={(e) => setAdvHumidity(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#052E1C]/70 mb-1">
                        {isAr ? 'السعر / الجرعة' : 'Price / Dosage'}
                      </label>
                      <input
                        maxLength={60}
                        value={advPrice}
                        onChange={(e) => setAdvPrice(e.target.value)}
                        placeholder={isAr ? 'مثال: 45,000 ل.س' : 'e.g. $12 / L'}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={advSubmitting}
                    className="w-full py-2.5 px-4 rounded-lg gloss-emerald text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isAr ? 'نشر في الصيدلية الزراعية' : 'Publish to Pharmacy Feed'}</span>
                  </button>
                </form>
              ) : (
                <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/75 space-y-3">
                  <p className="leading-relaxed">
                    {isAr
                      ? 'للنشر كصيدلية زراعية أو مهندس استشاري، يرجى تقديم طلب تسجيلك من تبويب "بوابة المزارعين" باختيار دور "صيدلية زراعية / مهندس" وانتظار اعتماد المشرفة العليا.'
                      : 'To publish advisories, register as an Agricultural Pharmacy / Engineer in the Farmers Portal and await Super Admin approval.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEntityType('pharmacy');
                      setActiveTab('farmer');
                    }}
                    className="px-4 py-2 rounded-lg bg-[#052E1C] text-white font-bold cursor-pointer"
                  >
                    {isAr ? 'التسجيل كصيدلية زراعية' : 'Register as Agri Pharmacy'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
