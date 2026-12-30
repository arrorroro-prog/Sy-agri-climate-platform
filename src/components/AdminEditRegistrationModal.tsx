import React, { useEffect, useState } from 'react';
import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Save,
  X,
} from 'lucide-react';
import {
  ApprovedRoleRecord,
  CoverageScope,
  EntityType,
  Language,
  ProfileUpdateRequestRecord,
  RegistrationRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  UNIFIED_PARTNER_CATEGORIES,
  normalizeCategoryId,
  resolveOptionalGpsCoordinates,
} from '../data/partnerCategories';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  sanitizeText,
} from '../firebase';
import {
  buildPhoneRegistryPayload,
  computePhoneHash,
  formatAreaDunams,
} from '../utils/phoneRegistry';
import { PartnerGpsCoverageFields } from './PartnerGpsCoverageFields';

interface AdminEditRegistrationModalProps {
  lang: Language;
  registration: RegistrationRecord;
  existingRole?: ApprovedRoleRecord;
  pendingUpdate?: ProfileUpdateRequestRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const AdminEditRegistrationModal: React.FC<
  AdminEditRegistrationModalProps
> = ({
  lang,
  registration,
  existingRole,
  pendingUpdate = null,
  onClose,
  onSaved,
}) => {
  const isAr = lang === 'ar';

  const [fullName, setFullName] = useState(registration.fullName || '');
  const [entityType, setEntityType] = useState<EntityType>(
    normalizeCategoryId(registration.entityType)
  );
  const [governorateId, setGovernorateId] = useState(
    SYRIA_GOVERNORATES.some((g) => g.id === registration.governorateId)
      ? registration.governorateId
      : 'damascus'
  );
  const [localityAddress, setLocalityAddress] = useState(
    registration.localityAddress || ''
  );
  const [areaDunams, setAreaDunams] = useState(
    String(
      typeof registration.areaDunams === 'number' ? registration.areaDunams : 0
    )
  );
  const [cropOrSpecialty, setCropOrSpecialty] = useState(
    registration.cropOrSpecialty || ''
  );
  const [phone, setPhone] = useState(registration.phone || '');
  const [coverageScope, setCoverageScope] = useState<CoverageScope>(
    registration.coverageScope || 'governorate'
  );
  const [latInput, setLatInput] = useState(
    typeof registration.lat === 'number' ? String(registration.lat) : ''
  );
  const [lngInput, setLngInput] = useState(
    typeof registration.lng === 'number' ? String(registration.lng) : ''
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [appliedIncomingBanner, setAppliedIncomingBanner] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, saving]);

  const handleApplyIncomingRequest = () => {
    if (!pendingUpdate) return;
    setFullName(pendingUpdate.fullName || fullName);
    setEntityType(normalizeCategoryId(pendingUpdate.requestedRole));
    if (SYRIA_GOVERNORATES.some((g) => g.id === pendingUpdate.governorateId)) {
      setGovernorateId(pendingUpdate.governorateId);
    }
    if (pendingUpdate.localityAddress) {
      setLocalityAddress(pendingUpdate.localityAddress);
    }
    if (typeof pendingUpdate.areaDunams === 'number') {
      setAreaDunams(String(pendingUpdate.areaDunams));
    }
    if (pendingUpdate.cropOrSpecialty) {
      setCropOrSpecialty(pendingUpdate.cropOrSpecialty);
    }
    if (pendingUpdate.phone) {
      setPhone(pendingUpdate.phone);
    }
    if (pendingUpdate.coverageScope) {
      setCoverageScope(pendingUpdate.coverageScope);
    }
    if (typeof pendingUpdate.lat === 'number') {
      setLatInput(String(pendingUpdate.lat));
    }
    if (typeof pendingUpdate.lng === 'number') {
      setLngInput(String(pendingUpdate.lng));
    }
    setAppliedIncomingBanner(true);
    setErrorMsg('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = sanitizeText(fullName.trim(), 120);
    const cleanPhone = sanitizeText(phone.trim(), 32);
    const cleanLocality = sanitizeText(localityAddress.trim(), 200);
    const cleanCrop = sanitizeText(cropOrSpecialty.trim(), 80);
    const safeGovId = SYRIA_GOVERNORATES.some((g) => g.id === governorateId)
      ? governorateId
      : 'damascus';
    const parsedArea = Number(areaDunams);

    if (cleanName.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).'
          : 'Please enter a valid full name (at least 2 characters).'
      );
      return;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال رقم هاتف صحيح (6 أحرف/أرقام على الأقل).'
          : 'Please enter a valid phone number.'
      );
      return;
    }
    if (cleanLocality.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال المنطقة أو العنوان.'
          : 'Please enter the locality/address.'
      );
      return;
    }
    if (cleanCrop.length < 2) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال المحصول أو نوع الخدمة.'
          : 'Please enter the crop or service.'
      );
      return;
    }
    if (!Number.isFinite(parsedArea) || parsedArea < 0 || parsedArea > 100000) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال مساحة صحيحة بالدونم (0 إلى 100000).'
          : 'Please enter a valid area in dunams (0 to 100000).'
      );
      return;
    }

    const gpsCheck = resolveOptionalGpsCoordinates(
      latInput,
      lngInput,
      safeGovId,
      isAr
    );
    if (!gpsCheck.ok || typeof gpsCheck.lat !== 'number' || typeof gpsCheck.lng !== 'number') {
      setErrorMsg(
        gpsCheck.error ||
          (isAr ? 'يرجى التحقق من إحداثيات GPS.' : 'Invalid GPS coordinates.')
      );
      return;
    }

    const safeArea = Number(parsedArea.toFixed(2));
    const isStaffEnteredSelf =
      registration.id.startsWith('merchant_proxy_') ||
      (Boolean(registration.enteredByUid) &&
        registration.enteredByUid === registration.ownerUid) ||
      (Boolean(auth.currentUser?.uid) &&
        registration.ownerUid === auth.currentUser?.uid) ||
      existingRole?.role === 'data_entry' ||
      existingRole?.role === 'agronomy_lead' ||
      existingRole?.role === 'marketing';

    setSaving(true);
    try {
      const [oldPhoneHash, newPhoneHash] = await Promise.all([
        computePhoneHash(registration.phone),
        computePhoneHash(cleanPhone),
      ]);

      const markerRef = doc(db, 'mapMarkers', registration.id);
      const solarRef = doc(db, 'solarProviders', registration.id);

      let markerExists = false;
      let solarExists = false;
      if (registration.status === 'approved') {
        const [markerSnap, solarSnap] = await Promise.all([
          getDoc(markerRef).catch(() => null),
          getDoc(solarRef).catch(() => null),
        ]);
        markerExists = Boolean(markerSnap?.exists());
        solarExists = Boolean(solarSnap?.exists());
      }

      const batch = writeBatch(db);
      const regRef = doc(db, 'registrations', registration.id);

      batch.update(regRef, {
        fullName: cleanName,
        entityType,
        governorateId: safeGovId,
        localityAddress: cleanLocality,
        areaDunams: safeArea,
        cropOrSpecialty: cleanCrop,
        phone: cleanPhone,
        coverageScope,
        lat: gpsCheck.lat,
        lng: gpsCheck.lng,
        updatedAt: serverTimestamp(),
      });

      if (registration.status === 'approved') {
        const markerBase = {
          registrationId: registration.id,
          ownerUid: registration.ownerUid,
          entityType,
          displayName: cleanName,
          governorateId: safeGovId,
          localityAddress: cleanLocality,
          crop: cleanCrop,
          season: registration.season || 'all',
          irrigationSystem: registration.irrigationSystem || 'advisory',
          areaDunams: safeArea,
          lat: gpsCheck.lat,
          lng: gpsCheck.lng,
          coverageScope,
          isActive: true,
          updatedAt: serverTimestamp(),
        };
        if (markerExists) {
          batch.set(markerRef, markerBase, { merge: true });
        } else {
          batch.set(markerRef, { ...markerBase, createdAt: serverTimestamp() });
        }

        if (!isStaffEnteredSelf) {
          batch.set(
            doc(db, 'approvedRoles', registration.ownerUid),
            {
              uid: registration.ownerUid,
              role: entityType,
              displayName: cleanName,
              governorateId: safeGovId,
              grantedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }

        if (entityType === 'solar_provider') {
          const solarBase = {
            registrationId: registration.id,
            ownerUid: registration.ownerUid,
            displayName: cleanName,
            governorateId: safeGovId,
            localityAddress: cleanLocality,
            specialty: cleanCrop,
            phone: cleanPhone,
            isActive: true,
            updatedAt: serverTimestamp(),
          };
          if (solarExists) {
            batch.set(solarRef, solarBase, { merge: true });
          } else {
            batch.set(solarRef, { ...solarBase, createdAt: serverTimestamp() });
          }
        } else if (solarExists) {
          batch.delete(solarRef);
        }
      }

      if (newPhoneHash) {
        batch.set(
          doc(db, 'phoneRegistry', newPhoneHash),
          buildPhoneRegistryPayload({
            phoneHash: newPhoneHash,
            displayName: cleanName,
            areaDunams: safeArea,
            entityType,
            governorateId: safeGovId,
            sourceType: 'registration',
            sourceId: registration.id,
          })
        );
      }

      if (oldPhoneHash && newPhoneHash && oldPhoneHash !== newPhoneHash) {
        batch.delete(doc(db, 'phoneRegistry', oldPhoneHash));
      }

      if (pendingUpdate) {
        batch.update(doc(db, 'profileUpdateRequests', pendingUpdate.id), {
          status: 'applied',
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      const gov = getGovernorateById(safeGovId);
      onSaved(
        isAr
          ? `تم حفظ تعديلات «${cleanName}» (${isAr ? gov.nameAr : gov.nameEn} · ${formatAreaDunams(safeArea)} دونم)${registration.status === 'approved' ? ' ومزامنة الخريطة والإحصائيات فوراً.' : '.'}`
          : `Saved updates for ${cleanName} (${gov.nameEn} · ${formatAreaDunams(safeArea)} dunams)${registration.status === 'approved' ? ' and synced map & stats.' : '.'}`
      );
      onClose();
    } catch (error) {
      setErrorMsg(
        isAr
          ? 'تعذر حفظ التعديلات حالياً. يرجى المحاولة مرة أخرى.'
          : 'Could not save changes right now. Please try again.'
      );
      try {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `registrations/${registration.id}`
        );
      } catch {
        // Error surfaced nicely in modal
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-reg-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#052E1C] border border-emerald-400/35 text-white shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#042316]/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="edit-reg-modal-title"
                className="text-sm sm:text-base font-extrabold text-white truncate"
              >
                {isAr
                  ? `تعديل بيانات الشريك / المزارع`
                  : `Edit Partner / Farmer Record`}
              </h3>
              <p className="text-[11px] text-emerald-200/80 truncate">
                {registration.fullName}
                {registration.partnerCode ? ` · ${registration.partnerCode}` : ''}
                {' · '}
                {registration.status === 'approved'
                  ? isAr
                    ? 'سينعكس فوراً على الخريطة والإحصائيات'
                    : 'Syncs immediately to map & stats'
                  : isAr
                    ? 'سيُحدّث السجل مباشرة في قاعدة البيانات'
                    : 'Updates record directly in Firestore'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {pendingUpdate && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="space-y-0.5 text-amber-100">
                <div className="font-extrabold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    {isAr
                      ? 'طلب تحديث ذاتي وارد لنفس رقم الهاتف'
                      : 'Incoming self-service update for this phone'}
                  </span>
                </div>
                <p className="text-[11px] text-amber-100/90">
                  {isAr
                    ? `الاسم: ${pendingUpdate.fullName} · المساحة المطلوبة: ${formatAreaDunams(pendingUpdate.areaDunams)} دونم · المحافظة: ${getGovernorateById(pendingUpdate.governorateId).nameAr}`
                    : `Name: ${pendingUpdate.fullName} · Area: ${formatAreaDunams(pendingUpdate.areaDunams)} dunams · Gov: ${getGovernorateById(pendingUpdate.governorateId).nameEn}`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleApplyIncomingRequest}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {appliedIncomingBanner
                    ? isAr
                      ? 'تمت التعبئة ✓'
                      : 'Loaded ✓'
                    : isAr
                      ? 'تعبئة التحديث'
                      : 'Load Update'}
                </span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'الاسم الكامل / المنشأة' : 'Full Name / Business'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'رقم الهاتف / الواتساب' : 'Phone / WhatsApp'}
              </label>
              <input
                type="tel"
                required
                minLength={6}
                maxLength={32}
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm font-mono-tabular text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'نوع النشاط (الفئات الموحّدة)' : 'Activity / Category'}
              </label>
              <select
                value={entityType}
                onChange={(e) => setEntityType(e.target.value as EntityType)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm font-semibold text-white focus:outline-none focus:border-emerald-400"
              >
                {UNIFIED_PARTNER_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {isAr ? cat.labelAr : cat.labelEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'المحافظة' : 'Governorate'}
              </label>
              <select
                value={governorateId}
                onChange={(e) => setGovernorateId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm font-semibold text-white focus:outline-none focus:border-emerald-400"
              >
                {SYRIA_GOVERNORATES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {isAr ? g.nameAr : g.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'المنطقة / القرية / العنوان' : 'Region / Locality'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={200}
                value={localityAddress}
                onChange={(e) => setLocalityAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-amber-200 mb-1">
                {isAr ? 'المساحة بالدونم' : 'Area (Dunams)'}
              </label>
              <input
                type="number"
                required
                min={0}
                max={100000}
                step="0.5"
                dir="ltr"
                value={areaDunams}
                onChange={(e) => setAreaDunams(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-amber-400/40 text-sm font-mono-tabular text-white focus:outline-none focus:border-amber-300"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'المحصول / الخدمة / التخصص' : 'Crop / Service / Specialty'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={cropOrSpecialty}
                onChange={(e) => setCropOrSpecialty(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#042316]/85 border border-white/10 p-3">
            <PartnerGpsCoverageFields
              lang={lang}
              tone="dark"
              compact
              idPrefix={`edit-modal-${registration.id}`}
              coverageScope={coverageScope}
              onChangeCoverageScope={setCoverageScope}
              latInput={latInput}
              lngInput={lngInput}
              onChangeLat={setLatInput}
              onChangeLng={setLngInput}
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2.5 text-xs font-bold text-rose-100">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                    ? 'حفظ التعديلات'
                    : 'Save Changes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
