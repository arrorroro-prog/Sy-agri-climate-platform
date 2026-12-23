import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { addDoc, collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  ClipboardCheck,
  Factory,
  Loader2,
  LogOut,
  MapPin,
  PackageCheck,
  Phone,
  ShieldAlert,
  Sprout,
  Stethoscope,
  Store,
  Sun,
  Truck,
  UserCheck,
  User as UserIcon,
} from 'lucide-react';
import { CoverageScope, EntityType, Language, PhoneRegistryRecord, RegistrationRecord, UnlockedFarmProfile } from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  UNIFIED_PARTNER_CATEGORIES,
  getPartnerCategoryMeta,
  resolveOptionalGpsCoordinates,
} from '../data/partnerCategories';
import {
  OperationType,
  clampSyriaLatLng,
  db,
  handleFirestoreError,
  sanitizeText,
} from '../firebase';
import {
  buildPhoneRegistryPayload,
  buildProfileUpdateRequestPayload,
  computePhoneHash,
  formatAreaDunams,
  lookupPhoneRegistry,
  normalizeSyrianPhone,
} from '../utils/phoneRegistry';
import { PartnerGpsCoverageFields } from './PartnerGpsCoverageFields';

interface MandatoryRegistrationModalProps {
  lang: Language;
  user: User;
  defaultGovernorateId: string;
  defaultEntityType?: EntityType;
  myRegistrations?: RegistrationRecord[];
  firestoreOnline: boolean | null;
  checkingExisting: boolean;
  onRetryConnection: () => void;
  onSignOut: () => void;
  onContinue?: () => void;
  onOpenElsoCalculator?: (payload: { governorateId: string; areaDunams: number }) => void;
  onOpenPrivacyPolicy?: () => void;
  onSubmitted: (payload: {
    entityType: EntityType;
    fullName: string;
    phone: string;
    governorateId: string;
    areaDunams: number;
    unlockedFarmerProfile?: UnlockedFarmProfile;
  }) => void;
}

export const MandatoryRegistrationModal: React.FC<MandatoryRegistrationModalProps> = ({
  lang,
  user,
  defaultGovernorateId,
  defaultEntityType = 'farmer',
  myRegistrations = [],
  firestoreOnline,
  checkingExisting,
  onRetryConnection,
  onSignOut,
  onContinue,
  onOpenElsoCalculator,
  onOpenPrivacyPolicy,
  onSubmitted,
}) => {
  const isAr = lang === 'ar';

  const [fullName, setFullName] = useState('');
  const [governorateId, setGovernorateId] = useState(
    defaultGovernorateId || 'damascus'
  );
  const [phone, setPhone] = useState('');
  const [entityType, setEntityType] = useState<EntityType>(defaultEntityType);
  const [coverageScope, setCoverageScope] = useState<CoverageScope>(
    defaultEntityType === 'factory' || defaultEntityType === 'transport'
      ? 'national'
      : 'local'
  );

  useEffect(() => {
    if (defaultEntityType && defaultEntityType !== 'farmer') {
      setEntityType(defaultEntityType);
      setCoverageScope(
        defaultEntityType === 'factory' || defaultEntityType === 'transport'
          ? 'national'
          : 'governorate'
      );
    }
  }, [defaultEntityType]);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [areaDunams, setAreaDunams] = useState('');
  const [tradeSector, setTradeSector] = useState('خضار وفواكه');
  const [solarSpecialty, setSolarSpecialty] = useState(
    'تنفيذ منظومات طاقة شمسية زراعية'
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedState, setSubmittedState] = useState<{
    entityType: EntityType;
    fullName: string;
    governorateId: string;
    areaDunams: number;
  } | null>(null);
  const [matchedPhoneRecord, setMatchedPhoneRecord] = useState<PhoneRegistryRecord | null>(null);
  const [matchedOwnReg, setMatchedOwnReg] = useState<RegistrationRecord | null>(null);
  const [updateMode, setUpdateMode] = useState(false);

  useEffect(() => {
    const normalized = normalizeSyrianPhone(phone);
    if (normalized.length < 8) {
      setMatchedPhoneRecord(null);
      setMatchedOwnReg(null);
      setUpdateMode(false);
      return;
    }

    const ownHit = myRegistrations.find(
      (r) => normalizeSyrianPhone(r.phone) === normalized
    );
    if (ownHit) {
      setMatchedOwnReg(ownHit);
      setMatchedPhoneRecord({
        phoneHash: '',
        displayName: ownHit.fullName,
        areaDunams: ownHit.areaDunams,
        entityType: ownHit.entityType,
        governorateId: ownHit.governorateId,
        sourceType: 'registration',
        sourceId: ownHit.id,
      });
      return;
    }

    setMatchedOwnReg(null);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void lookupPhoneRegistry(phone).then((record) => {
        if (cancelled) return;
        setMatchedPhoneRecord(record);
        if (!record) setUpdateMode(false);
      });
    }, 500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phone, myRegistrations]);

  const handleActivateUpdateMode = () => {
    if (!matchedPhoneRecord) return;
    setFullName(matchedPhoneRecord.displayName || fullName);
    if (SYRIA_GOVERNORATES.some((g) => g.id === matchedPhoneRecord.governorateId)) {
      setGovernorateId(matchedPhoneRecord.governorateId);
    }
    setEntityType(matchedPhoneRecord.entityType);
    setAreaDunams(String(matchedPhoneRecord.areaDunams ?? 0));
    setUpdateMode(true);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(fullName, 120);
    const cleanPhone = sanitizeText(phone, 32);
    if (cleanName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).'
          : 'Please enter your full name (at least 2 characters).'
      );
      return;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف أو واتساب صحيح.'
          : 'Please enter a valid phone or WhatsApp number.'
      );
      return;
    }
    if (!user.email || !user.emailVerified) {
      setErrorMsg(
        isAr
          ? 'يتطلب التسجيل بريداً إلكترونياً موثقاً من Google.'
          : 'A verified Google email address is required to register.'
      );
      return;
    }
    if (firestoreOnline !== true) {
      setErrorMsg(
        isAr
          ? 'قاعدة البيانات السحابية غير متاحة حالياً. اضغط إعادة المحاولة أدناه.'
          : 'Cloud database is currently unavailable. Please retry below.'
      );
      return;
    }

    const gpsCheck = resolveOptionalGpsCoordinates(latInput, lngInput, governorateId, isAr);
    if (!gpsCheck.ok) {
      setErrorMsg(
        gpsCheck.error || (isAr ? 'يرجى التحقق من إحداثيات GPS.' : 'Please verify GPS coordinates.')
      );
      return;
    }

    const gov = getGovernorateById(governorateId);
    const safeCoords = clampSyriaLatLng(
      gpsCheck.lat ?? gov.lat,
      gpsCheck.lng ?? gov.lng
    );
    const specialtyLabel =
      entityType === 'farmer'
        ? isAr
          ? 'زراعة عامة / أرض زراعية'
          : 'General Farming / Land'
        : entityType === 'engineer'
          ? isAr
            ? 'مهندس زراعي استشاري'
            : 'Consulting Agri Engineer'
          : entityType === 'merchant'
            ? tradeSector
            : entityType === 'solar_provider'
              ? solarSpecialty
              : entityType === 'factory'
                ? isAr
                  ? 'تغذية وتصنيع غذائي'
                  : 'Feed & Food Processing'
                : entityType === 'transport'
                  ? isAr
                    ? 'نقل زراعي وبرادات'
                    : 'Agri & Cold Transport'
                  : entityType === 'sorting_center'
                    ? isAr
                      ? 'فرز وتوضيب المحاصيل'
                      : 'Crop Sorting & Packing'
                    : isAr
                      ? 'صيدلية زراعية / بيطرية'
                      : 'Agri / Vet Pharmacy';

    const localityLabel = sanitizeText(
      isAr ? `مركز محافظة ${gov.nameAr}` : `${gov.nameEn} Center`,
      200
    );

    const parsedArea =
      entityType === 'farmer' ? Number(areaDunams) : 0;
    const safeAreaDunams =
      entityType === 'farmer' && Number.isFinite(parsedArea) && parsedArea > 0
        ? Math.min(100000, parsedArea)
        : 0;

    setSubmitting(true);
    try {
      const phoneHash = await computePhoneHash(cleanPhone);

      if (updateMode && matchedOwnReg && matchedOwnReg.status === 'pending') {
        await updateDoc(doc(db, 'registrations', matchedOwnReg.id), {
          fullName: cleanName,
          phone: cleanPhone,
          governorateId: gov.id,
          localityAddress: localityLabel,
          cropOrSpecialty: sanitizeText(specialtyLabel, 80),
          season: 'all',
          areaDunams: safeAreaDunams,
          irrigationSystem: entityType === 'farmer' ? 'drip' : 'advisory',
          lat: safeCoords.lat,
          lng: safeCoords.lng,
          coverageScope,
          updatedAt: serverTimestamp(),
        });
      } else if (updateMode && matchedPhoneRecord && phoneHash) {
        await setDoc(
          doc(db, 'profileUpdateRequests', phoneHash),
          buildProfileUpdateRequestPayload({
            phoneHash,
            fullName: cleanName,
            phone: cleanPhone,
            governorateId: gov.id,
            requestedRole: entityType,
            areaDunams: safeAreaDunams,
            localityAddress: localityLabel,
            cropOrSpecialty: sanitizeText(specialtyLabel, 80),
            coverageScope,
            lat: safeCoords.lat,
            lng: safeCoords.lng,
          })
        );
      } else {
        const regRef = await addDoc(collection(db, 'registrations'), {
          ownerUid: user.uid,
          ownerEmail: sanitizeText(user.email, 160),
          entityType,
          fullName: cleanName,
          phone: cleanPhone,
          governorateId: gov.id,
          localityAddress: localityLabel,
          cropOrSpecialty: sanitizeText(specialtyLabel, 80),
          season: 'all',
          areaDunams: safeAreaDunams,
          irrigationSystem: entityType === 'farmer' ? 'drip' : 'advisory',
          lat: safeCoords.lat,
          lng: safeCoords.lng,
          coverageScope,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (phoneHash) {
          await setDoc(
            doc(db, 'phoneRegistry', phoneHash),
            buildPhoneRegistryPayload({
              phoneHash,
              displayName: cleanName,
              areaDunams: safeAreaDunams,
              entityType,
              governorateId: gov.id,
              sourceType: 'registration',
              sourceId: regRef.id,
            })
          ).catch(() => undefined);
        }
      }

      const unlockedFarmerProfile: UnlockedFarmProfile | undefined =
        entityType === 'farmer'
          ? {
              fullName: cleanName,
              phone: cleanPhone,
              governorateId: gov.id,
              localityAddress: localityLabel,
              cropOrSpecialty: 'olives',
              season: 'all',
              areaDunams: safeAreaDunams,
              irrigationSystem: 'drip',
              wellDepth: 40,
              savedToCloud: true,
              submittedAtIso: new Date().toISOString(),
            }
          : undefined;

      setSubmittedState({
        entityType,
        fullName: cleanName,
        governorateId: gov.id,
        areaDunams: safeAreaDunams,
      });
      onSubmitted({
        entityType,
        fullName: cleanName,
        phone: cleanPhone,
        governorateId: gov.id,
        areaDunams: safeAreaDunams,
        unlockedFarmerProfile,
      });
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذّر حفظ بيانات التسجيل حالياً. يرجى المحاولة مرة أخرى.'
          : 'Could not save your registration right now. Please try again.'
      );
      try {
        handleFirestoreError(error, OperationType.CREATE, 'registrations');
      } catch {
        // Error logged by handleFirestoreError; keep inline feedback visible inside modal
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderCategoryIcon = (id: EntityType) => {
    switch (id) {
      case 'pharmacy':
        return <Stethoscope className="w-4 h-4 shrink-0" />;
      case 'engineer':
        return <UserCheck className="w-4 h-4 shrink-0" />;
      case 'solar_provider':
        return <Sun className="w-4 h-4 shrink-0" />;
      case 'merchant':
        return <Store className="w-4 h-4 shrink-0" />;
      case 'factory':
        return <Factory className="w-4 h-4 shrink-0" />;
      case 'transport':
        return <Truck className="w-4 h-4 shrink-0" />;
      case 'sorting_center':
        return <PackageCheck className="w-4 h-4 shrink-0" />;
      case 'farmer':
      case 'farmland':
      default:
        return <Sprout className="w-4 h-4 shrink-0" />;
    }
  };

  const roleOptions = UNIFIED_PARTNER_CATEGORIES.map((cat) => ({
    id: cat.id as EntityType,
    labelAr: cat.labelAr,
    labelEn: cat.labelEn,
    hintAr: cat.hintAr,
    hintEn: cat.hintEn,
    icon: renderCategoryIcon(cat.id),
  }));

  const tradeSectorOptions = [
    { value: 'خضار وفواكه', labelAr: 'خضار وفواكه', labelEn: 'Fruits & Vegetables' },
    { value: 'حمضيات وزيتون', labelAr: 'حمضيات وزيتون', labelEn: 'Citrus & Olives' },
    { value: 'حبوب وبقوليات', labelAr: 'حبوب وبقوليات', labelEn: 'Grains & Legumes' },
    { value: 'تصدير', labelAr: 'تصدير', labelEn: 'Export' },
  ];

  const solarSpecialtyOptions = [
    {
      value: 'تنفيذ منظومات طاقة شمسية زراعية',
      labelAr: 'تنفيذ منظومات طاقة شمسية زراعية',
      labelEn: 'Agricultural Solar Systems EPC',
    },
    {
      value: 'ضخ وري شمسي (VFD)',
      labelAr: 'ضخ وري شمسي (VFD)',
      labelEn: 'Solar Pumping & VFD Irrigation',
    },
    {
      value: 'تدفئة بيوت محمية وبرادات',
      labelAr: 'تدفئة بيوت محمية وبرادات',
      labelEn: 'Greenhouse Heating & Cold Storage',
    },
    {
      value: 'صيانة ودراسات هندسية ELSO',
      labelAr: 'صيانة ودراسات هندسية ELSO',
      labelEn: 'ELSO Engineering Studies & Maintenance',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-registration-title"
      className="fixed inset-0 z-[100] bg-[#052E1C]/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#FBF9F5] border border-emerald-500/30 shadow-2xl overflow-hidden text-[#052E1C]">
        {/* Header (no close button — strictly mandatory) */}
        <div className="deep-forest-surface text-white px-6 py-5 border-b border-emerald-500/30">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300 mb-1">
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>
              {isAr ? 'تسجيل حساب جديد · إلزامي' : 'New Account Onboarding · Required'}
            </span>
          </div>
          <h2
            id="mandatory-registration-title"
            className="text-lg sm:text-xl font-extrabold text-white"
          >
            {isAr
              ? 'إكمال بيانات التسجيل للمتابعة'
              : 'Complete Your Registration to Continue'}
          </h2>
          <p className="text-xs text-white/80 mt-1 break-all font-mono-tabular">
            {user.email}
          </p>
        </div>

        {/* Body */}
        <div className="p-6">
          {checkingExisting ? (
            <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="w-7 h-7 text-emerald-700 animate-spin" />
              <p className="text-sm font-bold text-[#052E1C]">
                {isAr
                  ? 'جاري التحقق من حالة تسجيل حسابك...'
                  : 'Checking your registration status...'}
              </p>
              <button
                type="button"
                onClick={onSignOut}
                className="mt-2 px-4 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          ) : firestoreOnline === false ? (
            <div className="py-6 space-y-4 text-center">
              <ShieldAlert className="w-9 h-9 text-amber-600 mx-auto" />
              <p className="text-sm font-bold text-[#052E1C]">
                {isAr
                  ? 'تعذّر الاتصال بقاعدة البيانات للتحقق من سجل حسابك.'
                  : 'Unable to reach the cloud database to verify your registration record.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onRetryConnection}
                  className="px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-bold cursor-pointer"
                >
                  {isAr ? 'إعادة المحاولة' : 'Retry Connection'}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          ) : submittedState ? (
            <div className="py-4 space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-extrabold text-[#052E1C]">
                {isAr
                  ? 'تم استلام طلبك وهو قيد المراجعة'
                  : 'Your registration request has been received and is under review'}
              </h3>
              <p className="text-xs sm:text-sm text-[#052E1C]/80 leading-relaxed">
                {submittedState.entityType === 'farmer'
                  ? isAr
                    ? `شكراً لك ${submittedState.fullName}. تم إرسال طلبك إلى لوحة المشرفة العليا لتثبيته على الخريطة، كما فُعّلت لك أدوات المزارع.`
                    : `Thank you, ${submittedState.fullName}. Your request is in the approval queue and farmer tools are now enabled.`
                  : submittedState.entityType === 'merchant'
                    ? isAr
                      ? `شكراً لك ${submittedState.fullName}. تم إرسال طلب اعتماد حساب التاجر إلى تبويب طلبات الاعتماد لدى المشرفة العليا، وبمجرد الموافقة ستتمكن من نشر طلبات الشراء الموثقة في البورصة.`
                      : `Thank you, ${submittedState.fullName}. Your wholesale merchant application is in the admin approvals queue for review.`
                    : submittedState.entityType === 'solar_provider'
                      ? isAr
                        ? `شكراً لك ${submittedState.fullName}. تم إرسال طلب اعتمادك كـ «شركة أو مهندس طاقة شمسية» إلى لوحة الإدارة العليا، وبمجرد الاعتماد سيظهر اسمك وأزرار التواصل المباشر معك ضمن قسم الشركات والمهندسين المعتمدين في محافظتك.`
                        : `Thank you, ${submittedState.fullName}. Once approved by Super Admin, your profile and direct contact buttons will appear in the certified solar directory.`
                      : isAr
                        ? `شكراً لك ${submittedState.fullName}. سيظهر طلبك في تبويب طلبات الاعتماد لدى المشرفة العليا، وستتفعّل صلاحياتك الكاملة فور الموافقة.`
                        : `Thank you, ${submittedState.fullName}. Your request is now visible in the admin approvals queue for review.`}
              </p>
              <div className="flex flex-col items-center justify-center gap-2.5 pt-1">
                {submittedState.entityType === 'farmer' && onOpenElsoCalculator && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenElsoCalculator({
                        governorateId: submittedState.governorateId,
                        areaDunams: submittedState.areaDunams,
                      })
                    }
                    className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] border border-amber-500/40 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-colors"
                  >
                    <span>
                      {isAr
                        ? 'احسب منظومة الطاقة والري لمزرعتك الآن (ELSO) ⚡'
                        : 'Calculate Your Farm Solar & Irrigation System (ELSO) ⚡'}
                    </span>
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
                  {onContinue && (
                    <button
                      type="button"
                      onClick={onContinue}
                      className="px-4 py-2 rounded-xl gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {submittedState.entityType === 'farmer'
                          ? isAr
                            ? 'متابعة إلى المنصة'
                            : 'Continue to Platform'
                          : isAr
                            ? 'تصفح التوقعات والحاسبة'
                            : 'Browse Forecasts & Calculator'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-[#052E1C]/75 leading-relaxed">
                {isAr
                  ? 'يرجى إكمال بيانات حسابك لإرسال طلبك إلى الإدارة وتفعيل الوصول إلى تبويبات المنصة.'
                  : 'Please complete your account details to submit your registration request and continue using the platform.'}
              </p>

              {/* Full Name or Business Name */}
              <div>
                <label
                  htmlFor="reg-modal-fullname"
                  className="block text-xs font-bold text-[#052E1C] mb-1.5"
                >
                  {entityType === 'sorting_center'
                    ? isAr
                      ? 'اسم مركز الفرز والتوضيب *'
                      : 'Sorting & Packing Center Name *'
                    : entityType === 'merchant' || entityType === 'factory' || entityType === 'transport'
                      ? isAr
                        ? 'الاسم أو اسم الشركة / المنشأة *'
                        : 'Name or Company / Facility *'
                      : entityType === 'solar_provider'
                        ? isAr
                          ? 'اسم شركة الطاقة الشمسية *'
                          : 'Solar Energy Company Name *'
                        : isAr
                          ? 'الاسم الكامل *'
                          : 'Full Name *'}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#052E1C]/45 absolute top-3 start-3 pointer-events-none" />
                  <input
                    id="reg-modal-fullname"
                    type="text"
                    autoComplete="off"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={
                      isAr
                        ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                        : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                    }
                    className="w-full h-10 ps-9 pe-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
              </div>

              {/* Governorate */}
              <div>
                <label
                  htmlFor="reg-modal-gov"
                  className="block text-xs font-bold text-[#052E1C] mb-1.5"
                >
                  {isAr ? 'المحافظة *' : 'Governorate *'}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-emerald-700 absolute top-3 start-3 pointer-events-none" />
                  <select
                    id="reg-modal-gov"
                    required
                    value={governorateId}
                    onChange={(e) => setGovernorateId(e.target.value)}
                    className="w-full h-10 ps-9 pe-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-semibold text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  >
                    {SYRIA_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isAr ? g.nameAr : g.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Phone / WhatsApp */}
              <div>
                <label
                  htmlFor="reg-modal-phone"
                  className="block text-xs font-bold text-[#052E1C] mb-1.5"
                >
                  {isAr ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp *'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#052E1C]/45 absolute top-3 start-3 pointer-events-none" />
                  <input
                    id="reg-modal-phone"
                    type="tel"
                    required
                    minLength={6}
                    maxLength={32}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-10 ps-9 pe-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                </div>
                {matchedPhoneRecord && (
                  <div
                    role="status"
                    className="mt-2 rounded-xl border border-amber-400/60 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
                  >
                    <p className="font-bold leading-relaxed">
                      {isAr
                        ? `رقم الهاتف مسجل مسبقاً باسم ${matchedPhoneRecord.displayName} بمساحة ${formatAreaDunams(matchedPhoneRecord.areaDunams)} دونم — هل تود تحديث بياناتك ومساحتك الحالية؟`
                        : `This phone is already registered under ${matchedPhoneRecord.displayName} (${formatAreaDunams(matchedPhoneRecord.areaDunams)} dunams) — update your existing record?`}
                    </p>
                    {!updateMode && (
                      <button
                        type="button"
                        onClick={handleActivateUpdateMode}
                        className="px-3 py-1.5 rounded-lg bg-[#052E1C] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        {isAr ? 'تحديث بياناتي ومساحتي' : 'Update Existing'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Account Type (8 Unified Categories) */}
              <div>
                <span className="block text-xs font-bold text-[#052E1C] mb-1.5">
                  {isAr ? 'نوع الحساب (8 فئات موحّدة) *' : 'Account Type (8 Unified Categories) *'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {roleOptions.map((opt) => {
                    const selected = entityType === opt.id;
                    const catMeta = getPartnerCategoryMeta(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setEntityType(opt.id);
                          setCoverageScope(
                            opt.id === 'transport' || opt.id === 'factory'
                              ? 'national'
                              : opt.id === 'farmer'
                                ? 'local'
                                : 'governorate'
                          );
                        }}
                        className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex flex-col gap-1 ${
                          selected
                            ? 'gloss-emerald text-white border-emerald-700 shadow-sm'
                            : 'bg-white border-[#052E1C]/15 text-[#052E1C] hover:border-emerald-600/50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-extrabold">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                            style={{ backgroundColor: catMeta.color }}
                          />
                          {opt.icon}
                          <span>{isAr ? opt.labelAr : opt.labelEn}</span>
                        </div>
                        <span
                          className={`text-[10px] leading-snug ${
                            selected ? 'text-white/85' : 'text-[#052E1C]/65'
                          }`}
                        >
                          {isAr ? opt.hintAr : opt.hintEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Farmer Area (Dunams) + Smart ELSO Alert (shown only when farmer is selected) */}
              {entityType === 'farmer' && (
                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="reg-modal-area-dunams"
                      className="block text-xs font-bold text-[#052E1C] mb-1.5"
                    >
                      {isAr ? 'مساحة المزرعة (بالدونم)' : 'Farm Area (Dunams)'}
                      <span className="text-[#052E1C]/50 font-semibold ms-1">
                        {isAr ? '(اختياري)' : '(Optional)'}
                      </span>
                    </label>
                    <div className="relative">
                      <Sprout className="w-4 h-4 text-emerald-700 absolute top-3 start-3 pointer-events-none" />
                      <input
                        id="reg-modal-area-dunams"
                        type="number"
                        min={0}
                        max={100000}
                        step="any"
                        value={areaDunams}
                        onChange={(e) => setAreaDunams(e.target.value)}
                        placeholder={isAr ? 'مثال: 15' : 'e.g. 15'}
                        className="w-full h-10 ps-9 pe-3 rounded-xl border border-[#052E1C]/20 bg-white text-sm font-mono-tabular text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>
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
              )}

              {/* Merchant Trade Sector (shown only when merchant is selected) */}
              {entityType === 'merchant' && (
                <div>
                  <label
                    htmlFor="reg-modal-trade-sector"
                    className="block text-xs font-bold text-[#052E1C] mb-1.5"
                  >
                    {isAr ? 'مجال التجارة *' : 'Trade Sector *'}
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-amber-600 absolute top-3 start-3 pointer-events-none" />
                    <select
                      id="reg-modal-trade-sector"
                      required
                      value={tradeSector}
                      onChange={(e) => setTradeSector(e.target.value)}
                      className="w-full h-10 ps-9 pe-3 rounded-xl border border-amber-500/40 bg-amber-50/40 text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    >
                      {tradeSectorOptions.map((sec) => (
                        <option key={sec.value} value={sec.value}>
                          {isAr ? sec.labelAr : sec.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Solar Provider Specialty (shown only when solar_provider is selected) */}
              {entityType === 'solar_provider' && (
                <div>
                  <label
                    htmlFor="reg-modal-solar-specialty"
                    className="block text-xs font-bold text-[#052E1C] mb-1.5"
                  >
                    {isAr ? 'مجال الطاقة الشمسية *' : 'Solar Energy Specialty *'}
                  </label>
                  <div className="relative">
                    <Sun className="w-4 h-4 text-amber-600 absolute top-3 start-3 pointer-events-none" />
                    <select
                      id="reg-modal-solar-specialty"
                      required
                      value={solarSpecialty}
                      onChange={(e) => setSolarSpecialty(e.target.value)}
                      className="w-full h-10 ps-9 pe-3 rounded-xl border border-amber-500/40 bg-amber-50/40 text-sm font-bold text-[#052E1C] focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                    >
                      {solarSpecialtyOptions.map((sec) => (
                        <option key={sec.value} value={sec.value}>
                          {isAr ? sec.labelAr : sec.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Optional GPS Coordinates & Geographic Coverage Scope */}
              <PartnerGpsCoverageFields
                lang={lang}
                coverageScope={coverageScope}
                onChangeCoverageScope={setCoverageScope}
                latInput={latInput}
                lngInput={lngInput}
                onChangeLat={setLatInput}
                onChangeLng={setLngInput}
                compact
                idPrefix="reg-modal-geo"
              />

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              {onOpenPrivacyPolicy && (
                <p className="text-[11px] text-[#052E1C]/75 leading-relaxed">
                  {isAr ? 'بإرسال هذا الطلب، فإنك توافق على ' : 'By submitting, you agree to our '}
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="font-bold text-emerald-800 hover:text-emerald-700 underline underline-offset-2 cursor-pointer"
                  >
                    سياسة الاستخدام والخصوصية
                  </button>
                  .
                </p>
              )}

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[42px] px-5 py-2.5 rounded-xl gloss-emerald text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {submitting
                      ? isAr
                        ? 'جاري الحفظ...'
                        : 'Saving...'
                      : updateMode
                        ? isAr
                          ? 'حفظ التحديث في نفس السجل'
                          : 'Save Update'
                        : isAr
                          ? 'إرسال'
                          : 'Submit'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onSignOut}
                  disabled={submitting}
                  className="min-h-[42px] px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
