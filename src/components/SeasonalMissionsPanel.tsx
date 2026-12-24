import React, { useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  PlusCircle,
  RefreshCw,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  Language,
  MarketListingRecord,
  RegistrationRecord,
  SeasonalMissionRecord,
  SeasonalMissionStatus,
} from '../types';
import { EXCHANGE_CROPS, getExchangeCropMeta } from '../data/marketCrops';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';

interface SeasonalMissionsPanelProps {
  lang: Language;
  missions: SeasonalMissionRecord[];
  /** True ONLY in Super Admin Console. False for Data Entry & Marketing staff. */
  isAdmin: boolean;
  /** Passed ONLY in Super Admin Console to compute real-time approved tons automatically. */
  registrations?: RegistrationRecord[];
  marketListings?: MarketListingRecord[];
}

export const SeasonalMissionsPanel: React.FC<SeasonalMissionsPanelProps> = ({
  lang,
  missions,
  isAdmin,
  registrations = [],
  marketListings = [],
}) => {
  const isAr = lang === 'ar';

  const [formOpen, setFormOpen] = useState(false);
  const [editingMissionId, setEditingMissionId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [targetCrop, setTargetCrop] = useState('citrus');
  const [targetTons, setTargetTons] = useState('100');
  const [qualityTerms, setQualityTerms] = useState('');
  const [status, setStatus] = useState<SeasonalMissionStatus>('active');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // For Super Admin, calculate live approved tons directly from linked approved registrations + market listings
  const liveApprovedTonsByMission = useMemo(() => {
    const totals = new Map<string, number>();
    if (!isAdmin) return totals;

    for (const r of registrations) {
      if (r.status === 'approved' && r.missionId && Number(r.estimatedTons) > 0) {
        totals.set(r.missionId, (totals.get(r.missionId) || 0) + Number(r.estimatedTons));
      }
    }
    for (const l of marketListings) {
      if (l.isApproved && l.missionId && Number(l.quantityTons) > 0) {
        totals.set(l.missionId, (totals.get(l.missionId) || 0) + Number(l.quantityTons));
      }
    }
    return totals;
  }, [isAdmin, registrations, marketListings]);

  const resetForm = () => {
    setEditingMissionId(null);
    setTitle('');
    setTargetCrop('citrus');
    setTargetTons('100');
    setQualityTerms('');
    setStatus('active');
    setFormOpen(false);
  };

  const openEditForm = (m: SeasonalMissionRecord) => {
    setEditingMissionId(m.id);
    setTitle(m.title);
    setTargetCrop(m.targetCrop);
    setTargetTons(String(m.targetTons));
    setQualityTerms(m.qualityTerms || '');
    setStatus(m.status);
    setFormOpen(true);
    setFeedback(null);
  };

  const handleSaveMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFeedback(null);

    const cleanTitle = sanitizeText(title, 120);
    const parsedTarget = Number(targetTons);
    const cleanQuality = sanitizeText(qualityTerms, 500);

    if (cleanTitle.length < 2) {
      setFeedback({
        type: 'err',
        msg: isAr ? 'يرجى إدخال اسم المهمة الموسمية.' : 'Please enter the mission title.',
      });
      return;
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0 || parsedTarget > 1000000) {
      setFeedback({
        type: 'err',
        msg: isAr
          ? 'يرجى إدخال كمية مستهدفة صالحة بالطن.'
          : 'Please enter a valid target quantity in tons.',
      });
      return;
    }

    setSaving(true);
    try {
      if (editingMissionId) {
        const liveTons = Number(
          (liveApprovedTonsByMission.get(editingMissionId) ?? 0).toFixed(2)
        );
        await updateDoc(doc(db, 'seasonalMissions', editingMissionId), {
          title: cleanTitle,
          targetCrop: sanitizeText(targetCrop, 60),
          targetTons: Number(parsedTarget.toFixed(2)),
          approvedTons: liveTons,
          qualityTerms: cleanQuality,
          status,
          updatedAt: serverTimestamp(),
        });
        setFeedback({
          type: 'ok',
          msg: isAr
            ? `تم تحديث المهمة «${cleanTitle}» بنجاح.`
            : `Updated mission "${cleanTitle}".`,
        });
      } else {
        await addDoc(collection(db, 'seasonalMissions'), {
          title: cleanTitle,
          targetCrop: sanitizeText(targetCrop, 60),
          targetTons: Number(parsedTarget.toFixed(2)),
          approvedTons: 0,
          qualityTerms: cleanQuality,
          status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setFeedback({
          type: 'ok',
          msg: isAr
            ? `تم إنشاء المهمة الموسمية «${cleanTitle}» ونشرها لفريق العمل.`
            : `Created seasonal mission "${cleanTitle}" for staff.`,
        });
      }
      resetForm();
    } catch (error) {
      handleFirestoreError(
        error,
        editingMissionId ? OperationType.UPDATE : OperationType.CREATE,
        editingMissionId ? `seasonalMissions/${editingMissionId}` : 'seasonalMissions'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSyncApprovedTons = async (m: SeasonalMissionRecord) => {
    if (!isAdmin) return;
    const liveTons = Number((liveApprovedTonsByMission.get(m.id) ?? 0).toFixed(2));
    setBusyId(m.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'seasonalMissions', m.id), {
        approvedTons: liveTons,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'ok',
        msg: isAr
          ? `تمت مزامنة مجموع الأطنان المعتمدة (${liveTons} طن) لمهمة «${m.title}».`
          : `Synced approved tons (${liveTons} t) for "${m.title}".`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `seasonalMissions/${m.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMission = async (m: SeasonalMissionRecord) => {
    if (!isAdmin) return;
    setBusyId(m.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'seasonalMissions', m.id));
      setFeedback({
        type: 'ok',
        msg: isAr ? `تم حذف المهمة «${m.title}».` : `Deleted mission "${m.title}".`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `seasonalMissions/${m.id}`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label={isAr ? 'المهام والحملات الموسمية الديناميكية' : 'Dynamic Seasonal Missions'}
      className="rounded-2xl bg-[#042316]/90 border border-emerald-400/35 text-white p-4 sm:p-5 shadow-md space-y-4 mb-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
            <Target className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'داخلي لفريق العمل والإدارة فقط (مخفي عن الزوار)'
                : 'Internal Staff & Admin Only (Hidden from Visitors)'}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-white">
            {isAr
              ? 'المهام والحملات الموسمية الديناميكية'
              : 'Dynamic Seasonal Missions & Campaigns'}
          </h3>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              if (formOpen) {
                resetForm();
              } else {
                setEditingMissionId(null);
                setFormOpen(true);
                setFeedback(null);
              }
            }}
            className="h-9 px-3.5 rounded-xl gloss-emerald text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {formOpen ? (
              <>
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
              </>
            ) : (
              <>
                <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{isAr ? 'إنشاء مهمة موسمية جديدة' : 'New Seasonal Mission'}</span>
              </>
            )}
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100'
              : 'bg-rose-500/20 border-rose-400/45 text-rose-100'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}

      {isAdmin && formOpen && (
        <form
          onSubmit={handleSaveMission}
          className="rounded-xl bg-white/5 border border-emerald-400/30 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'اسم المهمة الموسمية *' : 'Mission Name *'}
              </label>
              <input
                required
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: حملة توريد حمضيات الساحل - تصدير'
                    : 'e.g. Coastal Citrus Export Drive'
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'المحصول المستهدف *' : 'Target Crop *'}
              </label>
              <select
                value={targetCrop}
                onChange={(e) => setTargetCrop(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
              >
                {EXCHANGE_CROPS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isAr ? c.ar : c.en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'الكمية المستهدفة (بالطن) *' : 'Target Quantity (tons) *'}
              </label>
              <input
                required
                type="number"
                min={0.1}
                step="any"
                value={targetTons}
                onChange={(e) => setTargetTons(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'شروط الجودة للمزارع' : 'Farmer Quality Terms'}
              </label>
              <input
                type="text"
                maxLength={500}
                value={qualityTerms}
                onChange={(e) => setQualityTerms(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: نخب أول مفروز، قطاف مقص، صناديق بلاستيك نظيفة، خالٍ من الإصابات'
                    : 'e.g. Grade 1 sorted, scissor harvest, clean plastic crates'
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                {isAr ? 'حالة المهمة' : 'Status'}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SeasonalMissionStatus)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#052E1C] border border-white/20 text-xs font-bold text-white"
              >
                <option value="active">{isAr ? 'نشطة' : 'Active'}</option>
                <option value="paused">{isAr ? 'متوقفة مؤقتاً' : 'Paused'}</option>
                <option value="completed">{isAr ? 'مكتملة' : 'Completed'}</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg gloss-emerald text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              <span>
                {editingMissionId
                  ? isAr
                    ? 'حفظ تعديلات المهمة'
                    : 'Save Changes'
                  : isAr
                    ? 'حفظ المهمة ونشرها للفريق'
                    : 'Create & Publish'}
              </span>
            </button>
          </div>
        </form>
      )}

      {missions.length === 0 ? (
        <div className="rounded-xl bg-white/5 border border-dashed border-white/15 p-4 text-center text-xs text-emerald-100/75">
          {isAr
            ? isAdmin
              ? 'لا توجد مهام موسمية حالياً. اضغط «إنشاء مهمة موسمية جديدة» لإضافة أول حملة.'
              : 'لا توجد مهام وحملات موسمية نشطة حالياً من الإدارة العليا.'
            : isAdmin
              ? 'No seasonal missions yet. Click "New Seasonal Mission" to add one.'
              : 'No active seasonal missions assigned right now.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {missions.map((m) => {
            const cropMeta = getExchangeCropMeta(m.targetCrop);
            const liveTons = isAdmin
              ? Number((liveApprovedTonsByMission.get(m.id) ?? 0).toFixed(2))
              : Number((m.approvedTons || 0).toFixed(2));
            const target = Math.max(0.1, Number(m.targetTons) || 1);
            const pct = Math.min(100, Math.round((liveTons / target) * 100));
            const isDrifted =
              isAdmin && Math.abs(liveTons - Number(m.approvedTons || 0)) > 0.01;
            const busy = busyId === m.id;

            return (
              <div
                key={m.id}
                className="rounded-xl bg-[#052E1C]/90 border border-white/15 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-white">{m.title}</h4>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.status === 'active'
                            ? 'bg-emerald-500/25 border border-emerald-400/45 text-emerald-200'
                            : m.status === 'completed'
                              ? 'bg-sky-500/25 border border-sky-400/45 text-sky-200'
                              : 'bg-amber-500/25 border border-amber-400/45 text-amber-200'
                        }`}
                      >
                        {m.status === 'active'
                          ? isAr
                            ? 'نشطة'
                            : 'Active'
                          : m.status === 'completed'
                            ? isAr
                              ? 'مكتملة'
                              : 'Completed'
                            : isAr
                              ? 'متوقفة'
                              : 'Paused'}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-emerald-200/85">
                      {isAr ? 'المحصول المستهدف:' : 'Target Crop:'}{' '}
                      <span className="text-white">{isAr ? cropMeta.ar : cropMeta.en}</span>
                    </p>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1 shrink-0">
                      {isDrifted && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSyncApprovedTons(m)}
                          title={
                            isAr
                              ? 'مزامنة مجموع الأطنان المعتمدة ليظهر محدثاً للموظفين'
                              : 'Sync approved tons for staff view'
                          }
                          className="h-7 px-2 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-300/50 text-amber-100 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
                          <span>{isAr ? 'مزامنة' : 'Sync'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEditForm(m)}
                        aria-label={isAr ? 'تعديل المهمة' : 'Edit mission'}
                        className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-200 flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteMission(m)}
                        aria-label={isAr ? 'حذف المهمة' : 'Delete mission'}
                        className="h-7 w-7 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {m.qualityTerms && (
                  <p className="text-[11px] text-white/80 leading-relaxed bg-white/5 rounded-lg px-2.5 py-1.5 border border-white/10">
                    <span className="font-bold text-amber-200">
                      {isAr ? 'شروط الجودة: ' : 'Quality Terms: '}
                    </span>
                    {m.qualityTerms}
                  </p>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold font-mono-tabular">
                    <span className="text-emerald-200">
                      {isAr
                        ? `المعتمد: ${liveTons} / ${m.targetTons} طن`
                        : `Approved: ${liveTons} / ${m.targetTons} tons`}
                    </span>
                    <span className="text-white">{pct}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 100
                          ? 'bg-sky-400'
                          : pct >= 60
                            ? 'bg-emerald-400'
                            : 'bg-amber-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
