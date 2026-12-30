import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  setDoc,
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
  Lock,
  Snowflake,
} from 'lucide-react';
import {
  AdvisoryRecord,
  ApprovedRoleRecord,
  CoverageScope,
  DailyClimatePoint,
  EntityType,
  GovernorateInfo,
  IrrigationSystem,
  Language,
  PredictiveRecommendation,
  RegistrationRecord,
  SeasonType,
  SeasonalMissionRecord,
  UnlockedFarmProfile,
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
  UNIFIED_PARTNER_CATEGORIES,
  getPartnerCategoryMeta,
  normalizeCategoryId,
  resolveOptionalGpsCoordinates,
} from '../data/partnerCategories';
import {
  OperationType,
  clampSyriaLatLng,
  db,
  handleFirestoreError,
  resolveAccountDisplayName,
  sanitizeText,
} from '../firebase';
import { ELSO_CLIMATE_2021_2025 } from '../data/elsoDataset';
import { getExchangeCropMeta } from '../data/marketCrops';
import { fetchGovernorateForecast, getFrostPreventiveGuidance } from '../services/climateService';
import { PublicPartnerJoinCard } from './PublicPartnerJoinCard';
import { PartnerGpsCoverageFields } from './PartnerGpsCoverageFields';
import {
  buildPhoneRegistryPayload,
  buildProfileUpdateRequestPayload,
  computePhoneHash,
  formatAreaDunams,
  lookupPhoneRegistry,
  normalizeSyrianPhone,
} from '../utils/phoneRegistry';
import { PhoneRegistryRecord } from '../types';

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

const SOIL_TYPE_OPTIONS = [
  { ar: 'تربة طينية', en: 'Clay Soil' },
  { ar: 'تربة رملية', en: 'Sandy Soil' },
  { ar: 'تربة كلسية', en: 'Calcareous Soil' },
  { ar: 'تربة طمية خصبة', en: 'Fertile Loam Soil' },
  { ar: 'تربة حمراء بركانية', en: 'Red Volcanic Soil' },
  { ar: 'تربة مختلطة / أخرى', en: 'Mixed / Other' },
];

const WATER_SOURCE_OPTIONS = [
  { ar: 'بئر جوفي', en: 'Groundwater Well' },
  { ar: 'شبكة ري عامة', en: 'Public Irrigation Network' },
  { ar: 'بعلية (أمطار)', en: 'Rainfed' },
  { ar: 'نهر أو قناة ري', en: 'River or Canal' },
  { ar: 'خزان تجميع مياه', en: 'Water Collection Tank' },
];

const MERCHANT_ACTIVITY_OPTIONS = [
  { ar: 'محاصيل زراعية', en: 'Agricultural Crops' },
  { ar: 'مستلزمات زراعية', en: 'Agricultural Supplies' },
  { ar: 'نقل وتبريد', en: 'Transport & Cold Chain' },
  { ar: 'خضار وفواكه بالجملة', en: 'Wholesale Produce' },
  { ar: 'حبوب وزيوت', en: 'Grains & Oils' },
];

type SortingServiceId =
  | 'sorting_waxing_packing'
  | 'manual_sorting_packing'
  | 'cold_storage_rooms';

const SORTING_SERVICE_OPTIONS: Array<{
  id: SortingServiceId;
  ar: string;
  en: string;
  kwhPerTon: number;
  dailyHours: number;
  noteAr: string;
  noteEn: string;
}> = [
  {
    id: 'sorting_waxing_packing',
    ar: 'فرز وتشميع وتوضيب',
    en: 'Sorting, Waxing & Packing',
    kwhPerTon: 11,
    dailyHours: 8,
    noteAr: 'يشمل خطوط الغسيل والتشميع والتجفيف والفرز والتعبئة',
    noteEn: 'Covers washing, waxing, drying, grading & packing lines',
  },
  {
    id: 'manual_sorting_packing',
    ar: 'فرز يدوي وتعبئة',
    en: 'Manual Sorting & Packing',
    kwhPerTon: 4,
    dailyHours: 8,
    noteAr: 'يشمل سيور المناولة الخفيفة والإنارة والموازين والتوضيب',
    noteEn: 'Covers light conveyors, lighting, scales & packing',
  },
  {
    id: 'cold_storage_rooms',
    ar: 'غرف تبريد وتخزين',
    en: 'Cold Storage & Chilling Rooms',
    kwhPerTon: 19,
    dailyHours: 14,
    noteAr: 'يشمل التبريد الأولي وضواغط غرف التبريد المعزولة',
    noteEn: 'Covers pre-cooling & insulated cold-room compressors',
  },
];

const getEntityRoleLabel = (entityType: EntityType, isAr: boolean): string => {
  const meta = getPartnerCategoryMeta(entityType);
  return isAr ? meta.labelAr : meta.labelEn;
};

const getTimestampMs = (ts: unknown): number => {
  if (!ts) return 0;
  if (typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().getTime();
  }
  if (typeof (ts as { seconds?: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
};

const formatRegistrationDateTime = (ts: unknown, isAr: boolean): string => {
  const ms = getTimestampMs(ts);
  if (!ms) return isAr ? 'قيد التسجيل الآن' : 'Just submitted';
  return new Date(ms).toLocaleString(isAr ? 'ar-SY' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

interface EcosystemSectionProps {
  lang: Language;
  user: User | null;
  isSuperAdmin: boolean;
  approvedRole: ApprovedRoleRecord | null;
  selectedGov: GovernorateInfo;
  forecast?: DailyClimatePoint[];
  todayClimate: DailyClimatePoint | undefined;
  recommendation: PredictiveRecommendation;
  myRegistrations: RegistrationRecord[];
  advisories: AdvisoryRecord[];
  initialPortalGovId?: string;
  unlockedFarmProfile?: UnlockedFarmProfile | null;
  onUnlockFarmProfile?: (profile: UnlockedFarmProfile) => void;
  onRegistrationSubmitted?: () => void;
  onRequireSignIn: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenChatTopic: (topic: 'agronomy' | 'support', subject: string, targetUid?: string) => void;
  onOpenElsoCalculator?: (payload: { governorateId: string; areaDunams: number }) => void;
  embedded?: boolean;
  canEnterDetailedRegistration?: boolean;
  isDataEntryStaff?: boolean;
  onStaffLoginAdmin?: () => void;
  onStaffLoginDataEntry?: () => void;
  preferredEntityType?: EntityType | null;
  preselectSeq?: number;
  seasonalMissions?: SeasonalMissionRecord[];
}

export const EcosystemSection: React.FC<EcosystemSectionProps> = ({
  lang,
  user,
  isSuperAdmin,
  approvedRole,
  selectedGov,
  forecast = [],
  todayClimate,
  recommendation,
  myRegistrations,
  advisories,
  initialPortalGovId,
  unlockedFarmProfile = null,
  onUnlockFarmProfile,
  onRegistrationSubmitted,
  onRequireSignIn,
  onOpenPrivacyPolicy,
  onOpenChatTopic,
  onOpenElsoCalculator,
  embedded = false,
  canEnterDetailedRegistration = false,
  isDataEntryStaff = false,
  onStaffLoginAdmin,
  onStaffLoginDataEntry,
  preferredEntityType = null,
  preselectSeq = 0,
  seasonalMissions = [],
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
  const [areaDunams, setAreaDunams] = useState('');
  const [irrigationSystem, setIrrigationSystem] = useState<IrrigationSystem>('solar_pump');
  const [wellDepth, setWellDepth] = useState('40');
  const [soilType, setSoilType] = useState(SOIL_TYPE_OPTIONS[0].ar);
  const [waterSource, setWaterSource] = useState(WATER_SOURCE_OPTIONS[0].ar);
  const [merchantActivity, setMerchantActivity] = useState(MERCHANT_ACTIVITY_OPTIONS[0].ar);
  const [dailyCapacityTons, setDailyCapacityTons] = useState('');
  const [sortingService, setSortingService] = useState<SortingServiceId>('sorting_waxing_packing');
  const [targetCrops, setTargetCrops] = useState('');
  const [et0ByGov, setEt0ByGov] = useState<Record<string, number>>({});
  const [lat, setLat] = useState(selectedGov.lat);
  const [lng, setLng] = useState(selectedGov.lng);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [coverageScope, setCoverageScope] = useState<CoverageScope>('local');
  const [missionId, setMissionId] = useState('');
  const [estimatedTons, setEstimatedTons] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
    showElsoCta?: boolean;
    govId?: string;
    areaDunams?: number;
  } | null>(null);
  const [matchedStaffPhoneRecord, setMatchedStaffPhoneRecord] =
    useState<PhoneRegistryRecord | null>(null);
  const [staffUpdateMode, setStaffUpdateMode] = useState(false);

  useEffect(() => {
    const normalized = normalizeSyrianPhone(phone);
    if (!canEnterDetailedRegistration || normalized.length < 8) {
      setMatchedStaffPhoneRecord(null);
      setStaffUpdateMode(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void lookupPhoneRegistry(phone).then((rec) => {
        if (cancelled) return;
        setMatchedStaffPhoneRecord(rec);
        if (!rec) setStaffUpdateMode(false);
      });
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phone, canEnterDetailedRegistration]);

  const handleEnterStaffUpdateMode = () => {
    if (!matchedStaffPhoneRecord) return;
    setFullName(matchedStaffPhoneRecord.displayName || fullName);
    handleGovChange(matchedStaffPhoneRecord.governorateId);
    setEntityType(matchedStaffPhoneRecord.entityType);
    setAreaDunams(String(matchedStaffPhoneRecord.areaDunams ?? 0));
    setStaffUpdateMode(true);
    setFeedback(null);
  };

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
    if (preselectSeq > 0 && preferredEntityType) {
      setActiveTab('farmer');
      setEntityType(preferredEntityType);
      setCoverageScope(
        preferredEntityType === 'transport' || preferredEntityType === 'factory'
          ? 'national'
          : preferredEntityType === 'farmer'
            ? 'local'
            : 'governorate'
      );
      if (preferredEntityType === 'factory') {
        setCropOrSpecialty('تغذية وتصنيع غذائي');
      } else if (preferredEntityType === 'transport') {
        setCropOrSpecialty('نقل زراعي وبرادات');
      } else if (preferredEntityType === 'sorting_center') {
        setCropOrSpecialty('فرز وتشميع وتوضيب');
      }
    }
  }, [preferredEntityType, preselectSeq]);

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
    setLatInput('');
    setLngInput('');
  };

  const handleMiniMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 800;
    const y = ((e.clientY - rect.top) / rect.height) * 580;
    const coords = svgToLatLng(x, y);
    setLat(coords.lat);
    setLng(coords.lng);
    setLatInput(coords.lat.toFixed(5));
    setLngInput(coords.lng.toFixed(5));
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEnterDetailedRegistration || !user) {
      onRequireSignIn();
      return;
    }

    const parsedArea = Number(areaDunams);
    const parsedDepth = Number(wellDepth);
    if (
      entityType === 'farmer' &&
      (!fullName.trim() ||
        phone.trim().length < 6 ||
        !Number.isFinite(parsedArea) ||
        parsedArea <= 0 ||
        !Number.isFinite(parsedDepth) ||
        parsedDepth <= 0)
    ) {
      setFeedback({
        type: 'err',
        msg: isAr
          ? 'يرجى تعبئة الاسم والهاتف والمحافظة والمحصول والمساحة (دونم) وعمق البئر لحساب التقدير الذكي.'
          : 'Please complete Name, Phone, Governorate, Crop Type, Cultivated Area (donums), and Well Depth (m).',
      });
      return;
    }

    if (
      entityType === 'farmland' &&
      (!fullName.trim() ||
        phone.trim().length < 6 ||
        !Number.isFinite(parsedArea) ||
        parsedArea <= 0)
    ) {
      setFeedback({
        type: 'err',
        msg: isAr
          ? 'يرجى تعبئة اسم/وصف الأرض ورقم الهاتف والمساحة بالدونم.'
          : 'Please provide land name/description, phone number, and area in dunams.',
      });
      return;
    }

    if (
      entityType === 'merchant' &&
      (!fullName.trim() || phone.trim().length < 6 || localityAddress.trim().length < 2)
    ) {
      setFeedback({
        type: 'err',
        msg: isAr
          ? 'يرجى تعبئة اسم التاجر أو المنشأة، المحافظة، المنطقة/العنوان، ورقم الواتساب/الهاتف.'
          : 'Please provide merchant/business name, governorate, locality/address, and WhatsApp/phone.',
      });
      return;
    }

    const parsedCapacityTons = Number(dailyCapacityTons);
    if (
      entityType === 'sorting_center' &&
      (!fullName.trim() ||
        phone.trim().length < 6 ||
        !Number.isFinite(parsedCapacityTons) ||
        parsedCapacityTons <= 0 ||
        targetCrops.trim().length < 2)
    ) {
      setFeedback({
        type: 'err',
        msg: isAr
          ? 'يرجى تعبئة اسم مركز الفرز والتوضيب، رقم الهاتف، القدرة الاستيعابية اليومية (طن/يوم)، والمحاصيل المستهدفة.'
          : 'Please provide the sorting center name, phone, daily capacity (tons/day), and target crops.',
      });
      return;
    }

    const gpsCheck = resolveOptionalGpsCoordinates(latInput, lngInput, governorateId, isAr);
    if (!gpsCheck.ok) {
      setFeedback({
        type: 'err',
        msg: gpsCheck.error || (isAr ? 'يرجى التحقق من إحداثيات GPS.' : 'Invalid GPS coordinates.'),
      });
      return;
    }

    setFeedback(null);
    setSubmitting(true);
    const coords = gpsCheck.hasExplicitCoords
      ? clampSyriaLatLng(gpsCheck.lat ?? lat, gpsCheck.lng ?? lng)
      : clampSyriaLatLng(lat, lng);
    const resolvedGov = getGovernorateById(governorateId);
    const safeLocality = sanitizeText(
      localityAddress.trim() || (isAr ? resolvedGov.nameAr : resolvedGov.nameEn),
      200
    );
    const safeArea =
      entityType === 'merchant' ||
      entityType === 'pharmacy' ||
      entityType === 'engineer' ||
      entityType === 'solar_provider' ||
      entityType === 'factory' ||
      entityType === 'transport' ||
      entityType === 'sorting_center'
        ? 0
        : Math.max(0, Math.min(100000, parsedArea || 0));
    const safeDepth = Math.max(1, Math.min(1000, parsedDepth || 40));

    const selectedSortingMeta =
      SORTING_SERVICE_OPTIONS.find((opt) => opt.id === sortingService) ||
      SORTING_SERVICE_OPTIONS[0];
    const safeCapacityTons = Math.max(0.5, Math.min(5000, parsedCapacityTons || 0));
    const sortingSummary = sanitizeText(
      `${Number(safeCapacityTons.toFixed(1))} ${isAr ? 'طن/يوم' : 't/day'} · ${
        isAr ? selectedSortingMeta.ar : selectedSortingMeta.en
      } · ${targetCrops.trim() || (isAr ? 'حمضيات وفواكه' : 'Citrus & Fruits')}`,
      80
    );

    const resolvedCropOrSpecialty =
      entityType === 'farmland'
        ? sanitizeText(`${soilType} · ${waterSource}`, 80)
        : entityType === 'merchant'
          ? sanitizeText(merchantActivity, 80)
          : entityType === 'sorting_center'
            ? sortingSummary
            : entityType === 'factory'
              ? sanitizeText(cropOrSpecialty || 'تصنيع غذائي وتغذية', 80)
              : entityType === 'transport'
                ? sanitizeText(cropOrSpecialty || 'نقل زراعي وبرادات', 80)
                : entityType === 'engineer'
                  ? sanitizeText(cropOrSpecialty || 'استشارات زراعية ميدانية', 80)
                  : sanitizeText(cropOrSpecialty, 80);

    const resolvedSeason: SeasonType =
      entityType === 'farmland' ||
      entityType === 'merchant' ||
      entityType === 'factory' ||
      entityType === 'transport' ||
      entityType === 'sorting_center'
        ? 'all'
        : season;

    const resolvedIrrigation: IrrigationSystem =
      entityType === 'farmer' ? irrigationSystem : 'advisory';

    const buildUnlockedProfile = (savedToCloud: boolean): UnlockedFarmProfile => ({
      fullName: sanitizeText(fullName, 120),
      phone: sanitizeText(phone, 32),
      governorateId: sanitizeText(governorateId, 40),
      localityAddress: safeLocality,
      cropOrSpecialty: resolvedCropOrSpecialty,
      season: resolvedSeason,
      areaDunams: safeArea,
      irrigationSystem: resolvedIrrigation,
      wellDepth: safeDepth,
      savedToCloud,
      submittedAtIso: new Date().toISOString(),
    });

    if (!user && entityType === 'farmer') {
      const localProfile = buildUnlockedProfile(false);
      onUnlockFarmProfile?.(localProfile);
      onRegistrationSubmitted?.();
      setFeedback({
        type: 'ok',
        msg: isAr
          ? 'تم تسجيل بيانات مزرعتك وتفعيل التقدير الذكي (ELSO) والتنبيهات المخصصة لمحافظتك ومحصولك فوراً!'
          : 'Farm details registered! Your personalized ELSO Smart Estimator and tailored alerts are now unlocked.',
        showElsoCta: true,
        govId: resolvedGov.id,
        areaDunams: safeArea,
      });
      setSubmitting(false);
      return;
    }

    const path = 'registrations';
    const isPreviewDataEntry =
      isSuperAdmin && isDataEntryStaff && approvedRole?.role !== 'data_entry';
    const enteredByName = sanitizeText(
      isPreviewDataEntry
        ? isAr
          ? 'حساب معاينة تجريبي - بدون موظف معين'
          : 'Preview Account — No Assigned Staff'
        : approvedRole?.displayName?.trim() || user.email || '',
      120
    );
    try {
      const cleanName = sanitizeText(fullName, 120);
      const cleanPhone = sanitizeText(phone, 32);
      const phoneHash = await computePhoneHash(cleanPhone);

      if (staffUpdateMode && matchedStaffPhoneRecord && phoneHash) {
        if (isSuperAdmin && matchedStaffPhoneRecord.sourceType === 'registration' && matchedStaffPhoneRecord.sourceId) {
          await updateDoc(doc(db, path, matchedStaffPhoneRecord.sourceId), {
            entityType,
            fullName: cleanName,
            phone: cleanPhone,
            governorateId: sanitizeText(governorateId, 40),
            localityAddress: safeLocality,
            cropOrSpecialty: resolvedCropOrSpecialty,
            season: resolvedSeason,
            areaDunams: safeArea,
            irrigationSystem: resolvedIrrigation,
            lat: coords.lat,
            lng: coords.lng,
            coverageScope,
            ...(canEnterDetailedRegistration && entityType === 'farmer' && missionId
              ? {
                  missionId,
                  estimatedTons: Math.max(
                    0,
                    Math.min(100000, Number(estimatedTons) || 0)
                  ),
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
          await setDoc(
            doc(db, 'phoneRegistry', phoneHash),
            buildPhoneRegistryPayload({
              phoneHash,
              displayName: cleanName,
              areaDunams: safeArea,
              entityType,
              governorateId,
              sourceType: 'registration',
              sourceId: matchedStaffPhoneRecord.sourceId,
            })
          ).catch(() => undefined);
        } else {
          await setDoc(
            doc(db, 'profileUpdateRequests', phoneHash),
            buildProfileUpdateRequestPayload({
              phoneHash,
              fullName: cleanName,
              phone: cleanPhone,
              governorateId,
              requestedRole: entityType,
              areaDunams: safeArea,
              localityAddress: safeLocality,
              cropOrSpecialty: resolvedCropOrSpecialty,
              coverageScope,
              lat: coords.lat,
              lng: coords.lng,
            })
          );
        }
        setStaffUpdateMode(false);
        setMatchedStaffPhoneRecord(null);
        setFullName('');
        setPhone('');
        setLocalityAddress('');
        setAreaDunams('');
        setFeedback({
          type: 'ok',
          msg: isAr
            ? 'تم حفظ تحديث بيانات العضو ومساحته في نفس السجل بنجاح دون إنشاء تكرار.'
            : 'Updated existing partner record successfully without creating duplicates.',
        });
        setSubmitting(false);
        return;
      }

      const createdRegRef = await addDoc(collection(db, path), {
        ownerUid: user.uid,
        ownerEmail: sanitizeText(user.email || 'user@syria-agri.local', 160),
        entityType,
        fullName: cleanName,
        phone: cleanPhone,
        governorateId: sanitizeText(governorateId, 40),
        localityAddress: safeLocality,
        cropOrSpecialty: resolvedCropOrSpecialty,
        season: resolvedSeason,
        areaDunams: safeArea,
        irrigationSystem: resolvedIrrigation,
        lat: coords.lat,
        lng: coords.lng,
        coverageScope,
        status: 'registered',
        enteredByUid: user.uid,
        enteredByName,
        ...(canEnterDetailedRegistration && entityType === 'farmer' && missionId
          ? {
              missionId,
              estimatedTons: Math.max(
                0,
                Math.min(100000, Number(estimatedTons) || 0)
              ),
            }
          : {}),
        enteredAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (phoneHash) {
        await setDoc(
          doc(db, 'phoneRegistry', phoneHash),
          buildPhoneRegistryPayload({
            phoneHash,
            displayName: cleanName,
            areaDunams: safeArea,
            entityType,
            governorateId,
            sourceType: 'registration',
            sourceId: createdRegRef.id,
          })
        ).catch(() => undefined);
      }

      if (entityType === 'farmer') {
        const cloudProfile = buildUnlockedProfile(true);
        onUnlockFarmProfile?.(cloudProfile);
        onRegistrationSubmitted?.();
        setFullName('');
        setPhone('');
        setLocalityAddress('');
        setAreaDunams('');
        setMissionId('');
        setEstimatedTons('');
        setFeedback({
          type: 'ok',
          msg: isAr
            ? 'تم تسجيل ملف الشريك بنجاح (المرحلة 1: تسجيل) وتوثيق اسم الموظف ووقت الإدخال. بانتظار التوثيق والاعتماد النهائي من الإدارة العليا.'
            : 'Partner record saved (Stage 1: Registered) with staff audit log. Awaiting Super Admin verification & approval.',
          showElsoCta: true,
          govId: resolvedGov.id,
          areaDunams: safeArea,
        });
      } else {
        onRegistrationSubmitted?.();
        setFullName('');
        setPhone('');
        setLocalityAddress('');
        setAreaDunams('');
        setFeedback({
          type: 'ok',
          msg: isAr
            ? 'تم تسجيل ملف الشريك بنجاح (المرحلة 1: تسجيل) وتوثيق اسم الموظف ووقت الإدخال. بانتظار التوثيق وتحديد النسبة والاعتماد النهائي من الإدارة العليا.'
            : 'Partner record saved (Stage 1: Registered) with staff audit log. Awaiting Super Admin verification & final approval.',
        });
      }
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
        authorName: sanitizeText(
          approvedRole?.displayName?.trim() ||
            resolveAccountDisplayName(user.email, user.displayName, user.uid),
          120
        ),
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

  const fallbackFarmerReg = myRegistrations.find((r) => r.entityType === 'farmer') || null;
  const effectiveFarmProfile: UnlockedFarmProfile | null =
    unlockedFarmProfile ||
    (fallbackFarmerReg
      ? {
          fullName: fallbackFarmerReg.fullName,
          phone: fallbackFarmerReg.phone,
          governorateId: fallbackFarmerReg.governorateId,
          localityAddress: fallbackFarmerReg.localityAddress,
          cropOrSpecialty: fallbackFarmerReg.cropOrSpecialty,
          season: fallbackFarmerReg.season,
          areaDunams: fallbackFarmerReg.areaDunams,
          irrigationSystem: fallbackFarmerReg.irrigationSystem,
          wellDepth: 40,
          savedToCloud: true,
          submittedAtIso: '',
        }
      : null);

  const isEstimatorUnlocked = Boolean(effectiveFarmProfile);
  const estGovId = effectiveFarmProfile?.governorateId || governorateId;
  const formGov = getGovernorateById(estGovId);
  const elsoGovClimate =
    ELSO_CLIMATE_2021_2025[estGovId] || ELSO_CLIMATE_2021_2025.damascus;
  const psh = elsoGovClimate?.avgPeakSunHours ?? formGov.baseSolarKwh;
  const activeEt0 =
    estGovId === selectedGov.id && todayClimate?.et0Mm
      ? todayClimate.et0Mm
      : et0ByGov[estGovId] ??
        Number(Math.max(1.5, 1.5 + (psh - 3.5) * 0.72).toFixed(2));
  const estCrop = effectiveFarmProfile?.cropOrSpecialty || cropOrSpecialty;
  const estIrrig = effectiveFarmProfile?.irrigationSystem || irrigationSystem;
  const kc = CROP_KC_MAP[estCrop] ?? 0.8;
  const irrigationEff = IRRIGATION_EFFICIENCY_MAP[estIrrig] ?? 0.9;
  const areaDunamsNum = Math.max(
    0,
    Math.min(100000, effectiveFarmProfile?.areaDunams ?? (Number(areaDunams) || 0))
  );
  const wellDepthNum = Math.max(
    0,
    Math.min(1000, effectiveFarmProfile?.wellDepth ?? (Number(wellDepth) || 0))
  );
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

  // Sorting & Packing Center live ELSO Smart Estimator (based on daily tonnage & service line)
  const activeSortingServiceMeta =
    SORTING_SERVICE_OPTIONS.find((opt) => opt.id === sortingService) ||
    SORTING_SERVICE_OPTIONS[0];
  const sortingGovPsh =
    (ELSO_CLIMATE_2021_2025[governorateId] || ELSO_CLIMATE_2021_2025.damascus)
      ?.avgPeakSunHours ?? getGovernorateById(governorateId).baseSolarKwh;
  const rawSortingTons = Number(dailyCapacityTons);
  const hasCustomSortingTons = Number.isFinite(rawSortingTons) && rawSortingTons > 0;
  const sortingEstTons = hasCustomSortingTons
    ? Math.max(0.5, Math.min(5000, rawSortingTons))
    : 20;
  const sortingDailyEnergyKwh = Number(
    (sortingEstTons * activeSortingServiceMeta.kwhPerTon).toFixed(1)
  );
  const sortingPeakLoadKw = Math.max(
    1,
    Number(((sortingDailyEnergyKwh / activeSortingServiceMeta.dailyHours) * 1.25).toFixed(1))
  );
  const sortingPanelCount550W =
    sortingDailyEnergyKwh > 0 && sortingGovPsh > 0
      ? Math.max(1, Math.ceil(sortingDailyEnergyKwh / (sortingGovPsh * 0.55 * 0.8)))
      : 0;
  const sortingArrayKwp = Number((sortingPanelCount550W * 0.55).toFixed(2));
  const sortingMountingAreaM2 = Number((sortingPanelCount550W * 2.58 * 1.5).toFixed(1));
  const frostGuidance = getFrostPreventiveGuidance(forecast);

  // Sync bottom registration log ("طلباتي وسجل الاعتماد") 1-to-1 with the selected role above
  // Exception: engineer & pharmacy always display side-by-side in two separate columns.
  const selectedCategoryId = normalizeCategoryId(entityType);
  const selectedCategoryMeta = getPartnerCategoryMeta(selectedCategoryId);
  const isAdvisorsSplitView =
    selectedCategoryId === 'pharmacy' || selectedCategoryId === 'engineer';

  const sortedMyRegistrations = [...myRegistrations].sort(
    (a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt)
  );
  const engineerRegistrations = sortedMyRegistrations.filter(
    (reg) => normalizeCategoryId(reg.entityType) === 'engineer'
  );
  const pharmacyRegistrations = sortedMyRegistrations.filter(
    (reg) => normalizeCategoryId(reg.entityType) === 'pharmacy'
  );
  const exactRoleRegistrations = sortedMyRegistrations.filter(
    (reg) => normalizeCategoryId(reg.entityType) === selectedCategoryId
  );

  const displayedRegCount = isAdvisorsSplitView
    ? engineerRegistrations.length + pharmacyRegistrations.length
    : exactRoleRegistrations.length;

  const renderRegistrationCard = (reg: RegistrationRecord) => {
    const g = getGovernorateById(reg.governorateId);
    const roleLabel = getEntityRoleLabel(reg.entityType, isAr);
    const dateTimeLabel = formatRegistrationDateTime(reg.enteredAt || reg.createdAt, isAr);
    return (
      <div
        key={reg.id}
        className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/12 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                reg.entityType === 'solar_provider'
                  ? 'bg-amber-200 text-[#052E1C]'
                  : reg.entityType === 'engineer'
                    ? 'bg-blue-700 text-white'
                    : reg.entityType === 'pharmacy'
                      ? 'bg-cyan-700 text-white'
                      : 'bg-[#052E1C] text-white'
              }`}
            >
              {roleLabel}
            </span>
            {reg.partnerCode && (
              <span
                dir="ltr"
                className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[11px] font-bold font-mono-tabular"
              >
                {reg.partnerCode}
              </span>
            )}
          </div>

          <span className="flex items-center gap-1 text-xs font-bold">
            {reg.status === 'approved' ? (
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300/70 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {isAr ? 'معتمد' : 'Approved'}
              </span>
            ) : reg.status === 'verified' ? (
              <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 border border-sky-300/70 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {isAr ? 'قيد الاعتماد' : 'Pending Approval'}
              </span>
            ) : reg.status === 'rejected' ? (
              <span className="px-2 py-0.5 rounded-md bg-red-100 text-red-800 border border-red-300/70 inline-flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                {isAr ? 'مرفوض' : 'Rejected'}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300/70 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {isAr ? 'مسجل بانتظار التوثيق' : 'Registered (Pending Verification)'}
              </span>
            )}
          </span>
        </div>

        <div className="text-sm font-extrabold text-[#052E1C]">{reg.fullName}</div>

        <p className="text-xs text-[#052E1C]/75 leading-relaxed">
          {isAr ? g.nameAr : g.nameEn}
          {reg.localityAddress ? ` · ${reg.localityAddress}` : ''}
          {reg.cropOrSpecialty ? ` · ${reg.cropOrSpecialty}` : ''}
        </p>

        {reg.enteredByName && (
          <p className="text-[11px] font-semibold text-emerald-900/80">
            {isAr ? `أُدخل بواسطة: ${reg.enteredByName}` : `Entered by: ${reg.enteredByName}`}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#052E1C]/10 text-[11px] text-[#052E1C]/65">
          <span className="inline-flex items-center gap-1 font-mono-tabular">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{dateTimeLabel}</span>
          </span>
          {reg.areaDunams > 0 && (
            <span className="font-mono-tabular font-bold text-[#052E1C]/75">
              {reg.areaDunams} {isAr ? 'دونم' : 'dunams'}
            </span>
          )}
        </div>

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
  };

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
                ? 'بوابة التسجيل والاعتماد على الخريطة الوطنية'
                : 'National Map Registration & Approval Gate'}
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
              <span>{isAr ? 'التسجيل على الخريطة' : 'Map Registration'}</span>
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
              <span>{isAr ? 'النشرة الوقائية والمستلزمات' : 'Bulletins & Supplies'}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: PUBLIC QUICK-JOIN CARD OR STAFF DETAILED REGISTRATION FORM */}
        {activeTab === 'farmer' && !canEnterDetailedRegistration && (
          <PublicPartnerJoinCard
            lang={lang}
            defaultGovernorateId={selectedGov.id}
            defaultRequestedRole={preferredEntityType || undefined}
            preselectSeq={preselectSeq}
            onStaffLoginAdmin={onStaffLoginAdmin || onRequireSignIn}
            onStaffLoginDataEntry={onStaffLoginDataEntry || onRequireSignIn}
            onOpenPrivacyPolicy={onOpenPrivacyPolicy}
            signedInEmail={user && !canEnterDetailedRegistration ? user.email : null}
          />
        )}

        {activeTab === 'farmer' && canEnterDetailedRegistration && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Registration Form (Staff Only: Super Admin & Data Entry) */}
            <form
              onSubmit={handleRegisterSubmit}
              className="lg:col-span-7 bg-white border border-[#052E1C]/10 rounded-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="space-y-3 border-b border-[#052E1C]/10 pb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#052E1C]">
                    {isAr
                      ? 'نموذج التسجيل على الخريطة الوطنية'
                      : 'National Map Registration Form'}
                  </h3>
                  <p className="text-xs text-[#052E1C]/65 mt-0.5">
                    {isAr
                      ? 'المرحلة 1 (تسجيل): متاح للإدارة العليا وموظفي إدخال البيانات فقط. يُوثّق اسم المُدخل ووقت الإدخال تلقائياً.'
                      : 'Stage 1 (Registration): Restricted to Super Admin & Data Entry staff. Entry author and timestamp are logged automatically.'}
                  </p>
                  <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-900">
                    <span>
                      {isDataEntryStaff
                        ? isAr
                          ? 'صلاحية: موظف إدخال بيانات (تسجيل فقط)'
                          : 'Role: Data Entry Staff (Stage 1 only)'
                        : isAr
                          ? 'صلاحية: الإدارة العليا (Super Admin)'
                          : 'Role: Super Admin'}
                    </span>
                    {isDataEntryStaff && (
                      <>
                        <span className="text-emerald-700/70">·</span>
                        <span>
                          {isSuperAdmin && approvedRole?.role !== 'data_entry'
                            ? isAr
                              ? 'حساب معاينة تجريبي - بدون موظف معين'
                              : 'Preview Account — No Assigned Staff'
                            : approvedRole?.displayName?.trim() || user?.email || ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Unified 8-Category Selector */}
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#FBF9F5] rounded-xl border border-[#052E1C]/10">
                  {UNIFIED_PARTNER_CATEGORIES.map((cat) => {
                    const selected = entityType === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setEntityType(cat.id);
                          setCoverageScope(
                            cat.id === 'transport' || cat.id === 'factory'
                              ? 'national'
                              : cat.id === 'farmer'
                                ? 'local'
                                : 'governorate'
                          );
                          if (cat.id === 'farmer' && !(cropOrSpecialty in CROP_LABELS)) {
                            setCropOrSpecialty('olives');
                          } else if (cat.id === 'pharmacy') {
                            setCropOrSpecialty('وقاية نباتية وبيطرية');
                          } else if (cat.id === 'engineer') {
                            setCropOrSpecialty('استشارات زراعية ميدانية');
                          } else if (cat.id === 'solar_provider') {
                            setCropOrSpecialty('تنفيذ منظومات طاقة شمسية زراعية');
                          } else if (cat.id === 'factory') {
                            setCropOrSpecialty('تغذية وتصنيع غذائي');
                          } else if (cat.id === 'transport') {
                            setCropOrSpecialty('نقل زراعي وبرادات');
                          } else if (cat.id === 'sorting_center') {
                            setCropOrSpecialty('فرز وتشميع وتوضيب');
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                          selected
                            ? 'bg-[#052E1C] text-white shadow-xs'
                            : 'text-[#052E1C]/75 hover:bg-white'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span>{isAr ? cat.labelAr : cat.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {entityType === 'farmer'
                      ? isAr
                        ? 'اسم المزارع أو المزرعة'
                        : 'Farmer / Farm Name'
                      : entityType === 'sorting_center'
                        ? isAr
                          ? 'اسم مركز الفرز والتوضيب'
                          : 'Sorting & Packing Center Name'
                        : entityType === 'farmland'
                          ? isAr
                            ? 'اسم أو وصف الأرض الزراعية'
                            : 'Land Name / Description'
                          : entityType === 'merchant'
                            ? isAr
                              ? 'اسم التاجر أو المنشأة التجارية'
                              : 'Merchant / Business Name'
                            : entityType === 'solar_provider'
                              ? isAr
                                ? 'اسم الشركة أو مهندس الطاقة الشمسية'
                                : 'Solar Company / Engineer Name'
                              : isAr
                                ? 'الاسم / اسم المكتب أو المركز'
                                : 'Name / Center Name'}
                  </label>
                  <input
                    required
                    autoComplete="off"
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={
                      isAr
                        ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                        : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                    {entityType === 'merchant'
                      ? isAr
                        ? 'رقم الواتساب / الهاتف (سري للإدارة)'
                        : 'WhatsApp / Phone (Private to Admin)'
                      : isAr
                        ? 'رقم الهاتف (سري للإدارة فقط)'
                        : 'Phone Number (Private to Admin)'}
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

                {matchedStaffPhoneRecord && (
                  <div
                    role="status"
                    className="sm:col-span-2 rounded-xl border border-amber-400/60 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs text-amber-950"
                  >
                    <p className="font-bold leading-relaxed">
                      {isAr
                        ? `رقم الهاتف مسجل مسبقاً باسم ${matchedStaffPhoneRecord.displayName} بمساحة ${formatAreaDunams(matchedStaffPhoneRecord.areaDunams)} دونم — هل تود تحديث بياناتك ومساحتك الحالية؟`
                        : `Phone already registered under ${matchedStaffPhoneRecord.displayName} (${formatAreaDunams(matchedStaffPhoneRecord.areaDunams)} dunams) — update existing record?`}
                    </p>
                    {!staffUpdateMode && (
                      <button
                        type="button"
                        onClick={handleEnterStaffUpdateMode}
                        className="px-3 py-1.5 rounded-lg bg-[#052E1C] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        {isAr ? 'تحديث السجل الحالي' : 'Update Existing Record'}
                      </button>
                    )}
                  </div>
                )}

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
                    {entityType === 'merchant'
                      ? isAr
                        ? 'المنطقة / العنوان'
                        : 'Area / Address'
                      : isAr
                        ? 'العنوان / المنطقة / القرية'
                        : 'Locality / Village / Address'}
                  </label>
                  <input
                    required={
                      entityType === 'pharmacy' ||
                      entityType === 'solar_provider' ||
                      entityType === 'merchant'
                    }
                    minLength={entityType === 'merchant' ? 2 : undefined}
                    maxLength={200}
                    value={localityAddress}
                    onChange={(e) => setLocalityAddress(e.target.value)}
                    placeholder={isAr ? 'مثال: جبلة - سهل عكار' : 'e.g. Jableh - Akkar Plain'}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>

                {/* Role-specific fields for Merchant (Simple ID card ONLY) */}
                {entityType === 'merchant' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                      {isAr ? 'نشاط التاجر الرئيسي' : 'Primary Merchant Activity'}
                    </label>
                    <select
                      value={merchantActivity}
                      onChange={(e) => setMerchantActivity(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                    >
                      {MERCHANT_ACTIVITY_OPTIONS.map((opt) => (
                        <option key={opt.ar} value={opt.ar}>
                          {isAr ? opt.ar : opt.en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Role-specific fields for Agricultural Land */}
                {entityType === 'farmland' && (
                  <>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr ? 'المساحة بالدونم' : 'Area (Dunams)'}
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        max={100000}
                        step="any"
                        value={areaDunams}
                        onChange={(e) => setAreaDunams(e.target.value)}
                        placeholder={isAr ? 'مثال: 40' : 'e.g. 40'}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr ? 'نوع التربة' : 'Soil Type'}
                      </label>
                      <select
                        value={soilType}
                        onChange={(e) => setSoilType(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                      >
                        {SOIL_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.ar} value={opt.ar}>
                            {isAr ? opt.ar : opt.en}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr ? 'توفر مصدر المياه' : 'Water Source Availability'}
                      </label>
                      <select
                        value={waterSource}
                        onChange={(e) => setWaterSource(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-emerald-600"
                      >
                        {WATER_SOURCE_OPTIONS.map((opt) => (
                          <option key={opt.ar} value={opt.ar}>
                            {isAr ? opt.ar : opt.en}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                {/* Role-specific fields for Sorting & Packing Center */}
                {entityType === 'sorting_center' && (
                  <>
                    <div>
                      <label
                        htmlFor="sorting-capacity-tons"
                        className="block text-xs font-bold text-[#052E1C] mb-1.5"
                      >
                        {isAr
                          ? 'القدرة الاستيعابية اليومية (طن/يوم) *'
                          : 'Daily Capacity (Tons/Day) *'}
                      </label>
                      <input
                        id="sorting-capacity-tons"
                        type="number"
                        required
                        min={0.5}
                        max={5000}
                        step="any"
                        value={dailyCapacityTons}
                        onChange={(e) => setDailyCapacityTons(e.target.value)}
                        placeholder={isAr ? 'مثال: 20 طن' : 'e.g. 20 tons'}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="sorting-service-type"
                        className="block text-xs font-bold text-[#052E1C] mb-1.5"
                      >
                        {isAr
                          ? 'الخدمات المتوفرة في المركز *'
                          : 'Available Center Services *'}
                      </label>
                      <select
                        id="sorting-service-type"
                        value={sortingService}
                        onChange={(e) => setSortingService(e.target.value as SortingServiceId)}
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-semibold focus:outline-none focus:border-indigo-600"
                      >
                        {SORTING_SERVICE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {isAr ? opt.ar : opt.en}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="sorting-target-crops"
                        className="block text-xs font-bold text-[#052E1C] mb-1.5"
                      >
                        {isAr ? 'المحاصيل المستهدفة *' : 'Target Crops *'}
                      </label>
                      <input
                        id="sorting-target-crops"
                        type="text"
                        required
                        autoComplete="off"
                        minLength={2}
                        maxLength={60}
                        value={targetCrops}
                        onChange={(e) => setTargetCrops(e.target.value)}
                        placeholder={
                          isAr
                            ? 'مثال: حمضيات، تفاح، خضروات للتصدير'
                            : 'e.g. Citrus, apples, export vegetables'
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  </>
                )}

                {/* Shared Crop/Specialty & Season for Farmer / Pharmacy / Engineer / Solar / Factory / Transport */}
                {(entityType === 'farmer' ||
                  entityType === 'pharmacy' ||
                  entityType === 'engineer' ||
                  entityType === 'solar_provider' ||
                  entityType === 'factory' ||
                  entityType === 'transport') && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {entityType === 'farmer'
                          ? isAr
                            ? 'المحصول الرئيسي'
                            : 'Primary Crop'
                          : entityType === 'solar_provider'
                            ? isAr
                              ? 'مجال الطاقة الشمسية'
                              : 'Solar Energy Specialty'
                            : entityType === 'factory'
                              ? isAr
                                ? 'خط الإنتاج / التصنيع الغذائي'
                                : 'Production / Processing Line'
                              : entityType === 'transport'
                                ? isAr
                                  ? 'نوع الأسطول / البرادات'
                                  : 'Fleet / Cold Chain Type'
                                : entityType === 'engineer'
                                  ? isAr
                                    ? 'التخصص الهندسي الاستشاري'
                                    : 'Consulting Specialty'
                                  : isAr
                                    ? 'التخصص الزراعي / البيطري'
                                    : 'Agronomy / Vet Specialty'}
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
                  </>
                )}

                {entityType === 'farmer' && (
                  <>
                    <div className="sm:col-span-2 space-y-2.5">
                      <div>
                        <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                          {isAr ? 'مساحة المزرعة (بالدونم)' : 'Farm Area (Dunams)'}
                        </label>
                        <input
                          type="number"
                          required
                          min={1}
                          max={100000}
                          step="any"
                          value={areaDunams}
                          onChange={(e) => setAreaDunams(e.target.value)}
                          placeholder={isAr ? 'مثال: 25' : 'e.g. 25'}
                          className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                        />
                      </div>

                      <div
                        role="note"
                        className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-900 leading-relaxed"
                      >
                        {isAr
                          ? '☀️ تنبيه ذكي: بصفتك مزارعاً، يمكنك فور التسجيل استخدام حاسبة ELSO مجاناً لحساب استطاعة مضخة الري وألواح الطاقة الشمسية المناسبة لمساحة مزرعتك.'
                          : '☀️ Smart tip: As a farmer, right after registering you can use the ELSO calculator for free to size the irrigation pump and solar panels for your farm area.'}
                      </div>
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

                    <div>
                      <label className="block text-xs font-bold text-[#052E1C] mb-1.5">
                        {isAr
                          ? 'عمق البئر / الرفع الهيدروليكي بالمتر'
                          : 'Well Depth / Hydraulic Head (m)'}
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        max={1000}
                        step="1"
                        value={wellDepth}
                        onChange={(e) => setWellDepth(e.target.value)}
                        placeholder="40"
                        className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    {canEnterDetailedRegistration && (() => {
                      const activeMissions = seasonalMissions.filter(
                        (m) => m.status === 'active'
                      );
                      const selectedMission = activeMissions.find((m) => m.id === missionId);
                      return (
                        <div className="sm:col-span-2 rounded-xl bg-amber-50/90 border border-amber-300/80 p-3.5 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-extrabold text-amber-950 mb-1.5">
                                {isAr
                                  ? 'تابع لمهمة موسمية (خاص بفريق العمل)'
                                  : 'Linked Seasonal Mission (Staff Only)'}
                              </label>
                              <select
                                value={missionId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  setMissionId(nextId);
                                  if (!nextId) setEstimatedTons('');
                                }}
                                className="w-full h-10 px-3 rounded-lg border border-amber-400/70 bg-white text-xs sm:text-sm font-bold text-[#052E1C] focus:outline-none focus:border-amber-600"
                              >
                                <option value="">
                                  {isAr
                                    ? '— بدون ربط بمهمة موسمية —'
                                    : '— Not linked to a mission —'}
                                </option>
                                {activeMissions.map((m) => {
                                  const cm = getExchangeCropMeta(m.targetCrop);
                                  return (
                                    <option key={m.id} value={m.id}>
                                      {m.title} ({isAr ? cm.ar : cm.en} · {m.targetTons}{' '}
                                      {isAr ? 'طن' : 't'})
                                    </option>
                                  );
                                })}
                              </select>
                            </div>

                            {missionId && (
                              <div>
                                <label className="block text-xs font-extrabold text-amber-950 mb-1.5">
                                  {isAr
                                    ? 'الكمية التقديرية المتاحة (بالطن)'
                                    : 'Estimated Available Qty (tons)'}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={100000}
                                  step="any"
                                  value={estimatedTons}
                                  onChange={(e) => setEstimatedTons(e.target.value)}
                                  placeholder={isAr ? 'مثال: 12' : 'e.g. 12'}
                                  className="w-full h-10 px-3 rounded-lg border border-amber-400/70 bg-white text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-amber-600"
                                />
                              </div>
                            )}
                          </div>

                          {selectedMission?.qualityTerms ? (
                            <p className="text-[11px] font-bold text-amber-900 bg-white/80 rounded-lg px-2.5 py-1.5 border border-amber-200 leading-relaxed">
                              {isAr ? 'شروط الجودة المطلوبة: ' : 'Quality Terms: '}
                              {selectedMission.qualityTerms}
                            </p>
                          ) : activeMissions.length === 0 ? (
                            <p className="text-[11px] font-semibold text-amber-900/80">
                              {isAr
                                ? 'لا توجد مهام موسمية نشطة حالياً — يمكن للمشرفة العليا إضافتها من أعلى لوحة الإدارة.'
                                : 'No active seasonal missions yet — Super Admin can create one at the top of the admin console.'}
                            </p>
                          ) : null}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>

              {entityType === 'farmer' && (
                !isEstimatorUnlocked ? (
                  <div
                    aria-label={
                      isAr
                        ? 'تسجيل المزرعة لتفعيل التقدير الذكي'
                        : 'Register to Unlock ELSO Smart Estimator'
                    }
                    className="p-4 sm:p-5 rounded-xl bg-[#FBF9F5] border border-emerald-700/20 flex items-start gap-3"
                  >
                    <div className="w-9 h-9 rounded-lg bg-emerald-700/10 border border-emerald-700/20 flex items-center justify-center shrink-0 mt-0.5">
                      <Lock className="w-4 h-4 text-emerald-800" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
                        {isAr
                          ? 'التقدير الذكي للاحتياج المائي والشمسي (ELSO Smart Estimator)'
                          : 'ELSO Smart Water & Solar Estimator'}
                      </h4>
                      <p className="text-xs sm:text-sm font-semibold text-emerald-900 leading-relaxed">
                        {isAr
                          ? 'سجّل بيانات أرضك ومحصولك أعلاه لحساب احتياجك المائي والشمسي بدقة وتفعيل التنبيهات الذكية'
                          : 'Register your farm details above to calculate your exact water & solar needs and unlock smart alerts'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div
                    aria-label={
                      isAr
                        ? 'التقدير الذكي للاحتياج المائي والشمسي (ELSO Smart Estimator)'
                        : 'ELSO Smart Water & Solar Estimator'
                    }
                    className="p-4 rounded-xl bg-[#FBF9F5] border border-emerald-700/25 space-y-3"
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
                              ? `${formGov.nameAr} · حساب مخصص لـ ${effectiveFarmProfile?.fullName || 'مزرعتك'} (${areaDunamsNum} دونم)`
                              : `${formGov.nameEn} · Personalized for ${effectiveFarmProfile?.fullName || 'your farm'} (${areaDunamsNum} dunams)`}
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
                )
              )}

              {entityType === 'sorting_center' && (
                <div
                  aria-label={
                    isAr
                      ? 'التقدير الذكي لتشغيل خطوط الفرز والتبريد (ELSO Smart Estimator)'
                      : 'ELSO Smart Estimator for Sorting & Cold Storage Lines'
                  }
                  className="p-4 rounded-xl bg-[#FBF9F5] border border-indigo-600/25 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#052E1C]/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Gauge className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h4 className="text-xs sm:text-sm font-extrabold text-[#052E1C]">
                          {isAr
                            ? 'التقدير الذكي للاحتياج الكهربائي والشمسي لمراكز الفرز (ELSO Smart Estimator)'
                            : 'ELSO Smart Solar & Power Estimator (Sorting Center)'}
                        </h4>
                        <p className="text-[11px] text-[#052E1C]/65">
                          {isAr
                            ? `${getGovernorateById(governorateId).nameAr} · ${activeSortingServiceMeta.ar} · ${
                                hasCustomSortingTons
                                  ? `بقدرة ${sortingEstTons} طن/يوم`
                                  : `تقدير استرشادي على مثال ${sortingEstTons} طن/يوم`
                              }`
                            : `${getGovernorateById(governorateId).nameEn} · ${activeSortingServiceMeta.en} · ${
                                hasCustomSortingTons
                                  ? `${sortingEstTons} tons/day`
                                  : `Sample preview at ${sortingEstTons} tons/day`
                              }`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] font-mono-tabular font-bold text-[#052E1C]/80 bg-white px-2.5 py-1 rounded-lg border border-[#052E1C]/10">
                      <span>{activeSortingServiceMeta.kwhPerTon} kWh/t</span>
                      <span aria-hidden="true">·</span>
                      <span>PSH: {sortingGovPsh.toFixed(2)} h</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-lg bg-white border border-indigo-600/15">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-800 mb-1">
                        <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr ? 'الاحتياج الكهربائي اليومي' : 'Daily Electricity Need'}
                        </span>
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                        {sortingDailyEnergyKwh}{' '}
                        <span className="text-xs font-bold text-[#052E1C]/70">
                          {isAr ? 'kWh/يوم' : 'kWh/day'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#052E1C]/60 mt-0.5 font-mono-tabular">
                        {isAr
                          ? `${sortingEstTons} طن × ${activeSortingServiceMeta.kwhPerTon} ك.و.س/طن`
                          : `${sortingEstTons} t × ${activeSortingServiceMeta.kwhPerTon} kWh/t`}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-indigo-600/15">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 mb-1">
                        <Gauge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr ? 'الاستطاعة التشغيلية المقدّرة' : 'Estimated Operating Load'}
                        </span>
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                        {sortingPeakLoadKw}{' '}
                        <span className="text-xs font-bold text-[#052E1C]/70">kW</span>
                      </div>
                      <div className="text-[10px] text-[#052E1C]/60 mt-0.5">
                        {isAr
                          ? `تشغيل ${activeSortingServiceMeta.dailyHours} س/يوم (هامش إقلاع 25%)`
                          : `${activeSortingServiceMeta.dailyHours} h/day (+25% surge margin)`}
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-white border border-indigo-600/15">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 mb-1">
                        <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isAr ? 'المنظومة الشمسية المقترحة (550W)' : 'Recommended Solar (550W)'}
                        </span>
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#052E1C] font-mono-tabular">
                        {sortingPanelCount550W}{' '}
                        <span className="text-xs font-bold text-[#052E1C]/70">
                          {isAr ? 'لوح' : 'panels'}
                        </span>
                        <span className="text-xs font-bold text-emerald-700 ms-1.5">
                          ({sortingMountingAreaM2} {isAr ? 'م²' : 'm²'})
                        </span>
                      </div>
                      <div className="text-[10px] text-[#052E1C]/60 mt-0.5 font-mono-tabular">
                        {isAr
                          ? `القدرة ${sortingArrayKwp} kWp · معامل خسائر 20%`
                          : `${sortingArrayKwp} kWp · 20% system derate`}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] font-semibold text-indigo-900/80 leading-relaxed">
                    {isAr
                      ? `${activeSortingServiceMeta.noteAr}. ${
                          !hasCustomSortingTons
                            ? 'أدخل القدرة الاستيعابية اليومية بالطن/يوم أعلاه لتحديث الأرقام بدقة لمنشأتك.'
                            : 'تقدير أولي مبدئي يُستكمل بمعاينة هندسية لمواصفات المحركات والغرف المبردة.'
                        }`
                      : `${activeSortingServiceMeta.noteEn}. ${
                          !hasCustomSortingTons
                            ? 'Enter your daily tonnage above to update the estimate for your facility.'
                            : 'Preliminary estimate to be confirmed by an on-site engineering inspection.'
                        }`}
                  </p>
                </div>
              )}

              {/* Coverage Scope & Optional GPS Fields (synced with SVG mini-map below) */}
              <PartnerGpsCoverageFields
                lang={lang}
                coverageScope={coverageScope}
                onChangeCoverageScope={setCoverageScope}
                latInput={latInput}
                lngInput={lngInput}
                onChangeLat={(val) => {
                  setLatInput(val);
                  const n = Number(val);
                  if (Number.isFinite(n) && n >= 32 && n <= 37.6) setLat(n);
                }}
                onChangeLng={(val) => {
                  setLngInput(val);
                  const n = Number(val);
                  if (Number.isFinite(n) && n >= 35.5 && n <= 42.6) setLng(n);
                }}
                idPrefix="ecosystem-reg-geo"
              />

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
                  className={`p-3.5 rounded-xl text-xs font-semibold space-y-2.5 ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-600/30'
                      : 'bg-red-50 text-red-900 border border-red-300'
                  }`}
                >
                  <div>{feedback.msg}</div>
                  {feedback.type === 'ok' &&
                    feedback.showElsoCta &&
                    onOpenElsoCalculator && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenElsoCalculator({
                            governorateId: feedback.govId || governorateId,
                            areaDunams: feedback.areaDunams ?? (Number(areaDunams) || 0),
                          })
                        }
                        className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] border border-amber-500/40 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                      >
                        <span>
                          {isAr
                            ? 'احسب منظومة الطاقة والري لمزرعتك الآن (ELSO) ⚡'
                            : 'Calculate Your Farm Solar & Irrigation System (ELSO) ⚡'}
                        </span>
                      </button>
                    )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs text-[#052E1C]/65 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    {isAr
                      ? `يتم تسجيل ملف الشريك باسم المُدخل: ${
                          isSuperAdmin && isDataEntryStaff && approvedRole?.role !== 'data_entry'
                            ? 'حساب معاينة تجريبي - بدون موظف معين'
                            : approvedRole?.displayName?.trim() || user?.email || ''
                        }`
                      : `Logging entry under: ${
                          isSuperAdmin && isDataEntryStaff && approvedRole?.role !== 'data_entry'
                            ? 'Preview Account — No Assigned Staff'
                            : approvedRole?.displayName?.trim() || user?.email || ''
                        }`}
                  </span>
                  {onOpenPrivacyPolicy && (
                    <button
                      type="button"
                      onClick={onOpenPrivacyPolicy}
                      className="font-bold text-emerald-800 hover:text-emerald-700 underline underline-offset-2 cursor-pointer"
                    >
                      {isAr ? 'سياسة الاستخدام والخصوصية' : 'Privacy Policy'}
                    </button>
                  )}
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-lg gloss-emerald text-white text-sm font-bold hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {submitting
                    ? isAr
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : staffUpdateMode
                      ? isAr
                        ? 'حفظ التحديث في نفس السجل'
                        : 'Save Update to Same Record'
                      : isAr
                        ? 'حفظ الشريك (المرحلة 1: تسجيل)'
                        : 'Save Partner (Stage 1: Register)'}
                </button>
              </div>
            </form>

              {/* Right Column: Tailored Alerts (Strictly Gated Behind Registration) */}
            <div className="lg:col-span-5 space-y-5">
              {/* Tailored Climate & Frost Alerts Card */}
              {!isEstimatorUnlocked ? (
                <div className="bg-white border border-emerald-700/20 rounded-2xl p-6 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                    <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isAr
                        ? 'التنبيهات الذكية للري والصقيع مقفلة'
                        : 'Smart Irrigation & Frost Alerts Locked'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed">
                    {isAr
                      ? 'سجّل بيانات أرضك ومحصولك أعلاه لحساب احتياجك المائي والشمسي بدقة وتفعيل التنبيهات الذكية'
                      : 'Register your farm details above to calculate your exact water & solar needs and unlock smart alerts'}
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-emerald-600/25 rounded-2xl p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                      <Droplets className="w-4 h-4" />
                      {isAr
                        ? `التنبيهات المخصصة · ${formGov.nameAr}`
                        : `Tailored Farm Alerts · ${formGov.nameEn}`}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#052E1C]/65">
                      {todayClimate ? `${todayClimate.solarKwh} kWh/m²` : `${psh} PSH`}
                    </span>
                  </div>

                  {effectiveFarmProfile && (
                    <div className="text-[11px] font-bold text-[#052E1C] bg-[#FBF9F5] border border-[#052E1C]/10 rounded-lg px-3 py-1.5">
                      {effectiveFarmProfile.fullName} · {effectiveFarmProfile.areaDunams}{' '}
                      {isAr ? 'دونم' : 'dunams'} ·{' '}
                      {CROP_LABELS[effectiveFarmProfile.cropOrSpecialty as keyof typeof CROP_LABELS]?.[
                        isAr ? 'ar' : 'en'
                      ] || effectiveFarmProfile.cropOrSpecialty}
                    </div>
                  )}

                  <div>
                    <p className="text-sm font-bold text-[#052E1C] mb-1">
                      {isAr ? recommendation.solarWindowAr : recommendation.solarWindowEn}
                    </p>
                    <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                      {isAr ? recommendation.irrigationActionAr : recommendation.irrigationActionEn}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#052E1C]/10 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                      <Snowflake className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{isAr ? frostGuidance.titleAr : frostGuidance.titleEn}</span>
                    </div>
                    <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                      {isAr ? frostGuidance.adviceAr : frostGuidance.adviceEn}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Full-Width Section Directly Below Form: My Registration Applications & Approval Log */}
            <div
              id="my-registrations-section"
              className="lg:col-span-12 bg-white border border-[#052E1C]/12 rounded-2xl p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#052E1C]/10 pb-3.5">
                <div>
                  <h4 className="text-base sm:text-lg font-extrabold text-[#052E1C]">
                    {isAr ? 'طلباتي وسجل الاعتماد' : 'My Registration Applications'}
                  </h4>
                  <p className="text-xs text-[#052E1C]/65 mt-0.5">
                    {isAdvisorsSplitView
                      ? isAr
                        ? 'عرض المهندسين الزراعيين والصيدليات الزراعية والبيطرية في عمودين منفصلين مع حالة كل سجل.'
                        : 'Showing Agricultural Engineers and Agri/Vet Pharmacies in two separate columns with status.'
                      : isAr
                        ? `عرض سجلات فئة «${selectedCategoryMeta.labelAr}» فقط مطابقةً للدور المختار أعلاه.`
                        : `Showing "${selectedCategoryMeta.labelEn}" records only, matching the selected role above.`}
                  </p>
                </div>
                {user && (
                  <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#F3EFE6] border border-[#052E1C]/10 text-xs font-bold text-[#052E1C] font-mono-tabular">
                    {isAr
                      ? `عدد السجلات المعروضة: ${displayedRegCount}`
                      : `Showing: ${displayedRegCount}`}
                  </span>
                )}
              </div>

              {!user ? (
                <div className="space-y-3">
                  {selectedCategoryId === 'farmer' && effectiveFarmProfile && (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-600/25 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-[#052E1C] text-white text-[11px] font-bold">
                            {isAr ? 'مزارع' : 'Farmer'}
                          </span>
                          <span className="text-sm font-extrabold text-[#052E1C]">
                            {effectiveFarmProfile.fullName}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {isAr ? 'مفعّل محلياً' : 'Active Locally'}
                        </span>
                      </div>
                      <p className="text-xs text-[#052E1C]/75">
                        {isAr ? formGov.nameAr : formGov.nameEn} · {effectiveFarmProfile.areaDunams}{' '}
                        {isAr ? 'دونم' : 'dunams'} · {effectiveFarmProfile.wellDepth}{' '}
                        {isAr ? 'م بئر' : 'm well'}
                      </p>
                      {effectiveFarmProfile.submittedAtIso && (
                        <p className="text-[11px] text-[#052E1C]/60 font-mono-tabular flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            {formatRegistrationDateTime(effectiveFarmProfile.submittedAtIso, isAr)}
                          </span>
                        </p>
                      )}
                    </div>
                  )}
                  <div className="p-4 rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 text-xs text-[#052E1C]/75 flex flex-wrap items-center justify-between gap-3">
                    <span>
                      {isAr
                        ? 'سجّل الدخول بحساب Google لعرض جميع طلباتك المسجلة وحالة اعتمادها على الخريطة الوطنية.'
                        : 'Sign in with Google to view all your submitted requests and national map approval status.'}
                    </span>
                    <button
                      type="button"
                      onClick={onRequireSignIn}
                      className="px-4 py-1.5 rounded-lg bg-[#052E1C] text-white font-bold whitespace-nowrap cursor-pointer"
                    >
                      {isAr ? 'تسجيل الدخول' : 'Sign In'}
                    </button>
                  </div>
                </div>
              ) : isAdvisorsSplitView ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {/* Column 1: Agricultural Engineers */}
                  <div className="rounded-xl border border-blue-200/90 bg-blue-50/35 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-blue-200/80">
                      <h5 className="text-sm font-extrabold text-blue-950 flex items-center gap-2">
                        <Stethoscope className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>
                          {isAr ? 'المهندسون الزراعيون' : 'Agricultural Engineers'}
                        </span>
                      </h5>
                      <span className="px-2 py-0.5 rounded-md bg-blue-100 border border-blue-300/70 text-[11px] font-bold text-blue-900 font-mono-tabular">
                        {engineerRegistrations.length}
                      </span>
                    </div>
                    {engineerRegistrations.length === 0 ? (
                      <div className="p-4 rounded-xl bg-white/80 border border-dashed border-blue-200 text-center text-xs text-[#052E1C]/65">
                        {isAr
                          ? 'لا توجد سجلات مهندسين زراعيين بعد.'
                          : 'No agricultural engineer records yet.'}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {engineerRegistrations.map((reg) => renderRegistrationCard(reg))}
                      </div>
                    )}
                  </div>

                  {/* Column 2: Agricultural & Veterinary Pharmacies */}
                  <div className="rounded-xl border border-cyan-200/90 bg-cyan-50/35 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-cyan-200/80">
                      <h5 className="text-sm font-extrabold text-cyan-950 flex items-center gap-2">
                        <Plus className="w-4 h-4 text-cyan-700 shrink-0" />
                        <span>
                          {isAr
                            ? 'الصيدليات الزراعية والبيطرية'
                            : 'Agri & Veterinary Pharmacies'}
                        </span>
                      </h5>
                      <span className="px-2 py-0.5 rounded-md bg-cyan-100 border border-cyan-300/70 text-[11px] font-bold text-cyan-900 font-mono-tabular">
                        {pharmacyRegistrations.length}
                      </span>
                    </div>
                    {pharmacyRegistrations.length === 0 ? (
                      <div className="p-4 rounded-xl bg-white/80 border border-dashed border-cyan-200 text-center text-xs text-[#052E1C]/65">
                        {isAr
                          ? 'لا توجد سجلات صيدليات زراعية أو بيطرية بعد.'
                          : 'No agri/veterinary pharmacy records yet.'}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {pharmacyRegistrations.map((reg) => renderRegistrationCard(reg))}
                      </div>
                    )}
                  </div>
                </div>
              ) : exactRoleRegistrations.length === 0 ? (
                <div className="p-5 rounded-xl bg-[#FBF9F5] border border-dashed border-[#052E1C]/20 text-center space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-[#052E1C]/80">
                    {isAr
                      ? `لا توجد سجلات مطابقة لفئة «${selectedCategoryMeta.labelAr}» بعد.`
                      : `No records matching "${selectedCategoryMeta.labelEn}" yet.`}
                  </p>
                  <p className="text-xs text-[#052E1C]/65">
                    {isAr
                      ? 'أكمل نموذج التسجيل أعلاه ثم اضغط «إرسال للاعتماد» ليظهر السجل وحالته هنا فوراً.'
                      : 'Complete the form above and click "Submit for Approval" to track it here immediately.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {exactRoleRegistrations.map((reg) => renderRegistrationCard(reg))}
                </div>
              )}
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
