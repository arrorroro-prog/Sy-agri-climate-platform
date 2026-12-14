import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BellPlus,
  CheckCircle2,
  Database,
  Download,
  QrCode,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ChatThreadRecord,
  DataHubConfigRecord,
  Language,
  MarketListingRecord,
  RegistrationRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import { OperationType, db, handleFirestoreError, sanitizeText } from '../firebase';

interface SuperAdminConsoleProps {
  lang: Language;
  registrations: RegistrationRecord[];
  marketListings: MarketListingRecord[];
  chatThreads: ChatThreadRecord[];
  dataHubConfig: DataHubConfigRecord;
  onOpenChatDrawer: () => void;
  embedded?: boolean;
}

export const SuperAdminConsole: React.FC<SuperAdminConsoleProps> = ({
  lang,
  registrations,
  marketListings,
  chatThreads,
  dataHubConfig,
  onOpenChatDrawer,
  embedded = false,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<'registrations' | 'market' | 'alerts' | 'datahub' | 'chats'>(
    'registrations'
  );
  const [statusMsg, setStatusMsg] = useState('');

  // Broadcast Alert Form
  const [alertGov, setAlertGov] = useState('all');
  const [alertSev, setAlertSev] = useState<'info' | 'warning' | 'alert' | 'success'>('warning');
  const [alertTitleAr, setAlertTitleAr] = useState('');
  const [alertTitleEn, setAlertTitleEn] = useState('');
  const [alertBodyAr, setAlertBodyAr] = useState('');
  const [alertBodyEn, setAlertBodyEn] = useState('');

  // DataHub Config Form
  const [tableauUrl, setTableauUrl] = useState(dataHubConfig.tableauUrl || '');
  const [lookerUrl, setLookerUrl] = useState(dataHubConfig.lookerStudioUrl || '');
  const [sheetsUrl, setSheetsUrl] = useState(dataHubConfig.googleSheetsCsvUrl || '');
  const [colabUrl, setColabUrl] = useState(dataHubConfig.colabNotebookUrl || '');
  const [notesAr, setNotesAr] = useState(dataHubConfig.notesAr || '');
  const [notesEn, setNotesEn] = useState(dataHubConfig.notesEn || '');

  // High-res 1024x1024 Presentation QR Code
  const PRESENTATION_URL = 'https://sy-agri-climate-platform.pages.dev';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(PRESENTATION_URL, {
      width: 1024,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // Ignore unexpected canvas error
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = 'sy-agri-qr.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleApproveRegistration = async (reg: RegistrationRecord) => {
    const batch = writeBatch(db);
    const regRef = doc(db, 'registrations', reg.id);
    const markerRef = doc(db, 'mapMarkers', reg.id);
    const roleRef = doc(db, 'approvedRoles', reg.ownerUid);
    const notifRef = doc(collection(db, 'notifications'));

    batch.update(regRef, {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });

    batch.set(markerRef, {
      registrationId: reg.id,
      ownerUid: reg.ownerUid,
      entityType: reg.entityType,
      displayName: sanitizeText(reg.fullName, 120),
      governorateId: reg.governorateId,
      localityAddress: sanitizeText(reg.localityAddress, 200),
      crop: sanitizeText(reg.cropOrSpecialty, 80),
      season: reg.season,
      irrigationSystem: reg.irrigationSystem,
      areaDunams: reg.areaDunams,
      lat: reg.lat,
      lng: reg.lng,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(roleRef, {
      uid: reg.ownerUid,
      role: reg.entityType,
      displayName: sanitizeText(reg.fullName, 120),
      governorateId: reg.governorateId,
      grantedAt: serverTimestamp(),
    });

    const gov = getGovernorateById(reg.governorateId);
    batch.set(notifRef, {
      recipientUid: reg.ownerUid,
      isBroadcast: true,
      severity: 'success',
      governorateId: reg.governorateId,
      titleAr: `اعتماد موقع جديد في ${gov.nameAr}`,
      titleEn: `New Approved Pin in ${gov.nameEn}`,
      bodyAr: `تم اعتماد ${reg.fullName} (${reg.localityAddress}) وإضافته تلقائياً على خريطة سوريا.`,
      bodyEn: `${reg.fullName} (${reg.localityAddress}) has been approved and added to the Syria map.`,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setStatusMsg(
        isAr
          ? `تم اعتماد ${reg.fullName} وإظهار موقعه على الخريطة فوراً.`
          : `Approved ${reg.fullName} and published marker to the Syria map.`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'registrations/mapMarkers/approvedRoles');
    }
  };

  const handleRejectRegistration = async (reg: RegistrationRecord) => {
    try {
      await updateDoc(doc(db, 'registrations', reg.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'mapMarkers', reg.id)).catch(() => undefined);
      setStatusMsg(isAr ? `تم رفض طلب ${reg.fullName}.` : `Rejected ${reg.fullName}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `registrations/${reg.id}`);
    }
  };

  const handleToggleMarketApproval = async (item: MarketListingRecord) => {
    try {
      await updateDoc(doc(db, 'marketListings', item.id), {
        isApproved: !item.isApproved,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `marketListings/${item.id}`);
    }
  };

  const handleDeleteMarketListing = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'marketListings', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `marketListings/${id}`);
    }
  };

  const handleSendBroadcastAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'notifications'), {
        recipientUid: 'all',
        isBroadcast: true,
        severity: alertSev,
        governorateId: alertGov,
        titleAr: sanitizeText(alertTitleAr || alertTitleEn, 160),
        titleEn: sanitizeText(alertTitleEn || alertTitleAr, 160),
        bodyAr: sanitizeText(alertBodyAr || alertBodyEn, 500),
        bodyEn: sanitizeText(alertBodyEn || alertBodyAr, 500),
        createdAt: serverTimestamp(),
      });
      setAlertTitleAr('');
      setAlertTitleEn('');
      setAlertBodyAr('');
      setAlertBodyEn('');
      setStatusMsg(
        isAr
          ? 'تم إرسال التنبيه الفوري لجميع المستخدمين.'
          : 'Live broadcast alert sent to all users.'
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'notifications');
    }
  };

  const handleSaveDataHub = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'appSettings', 'dataHub'), {
        isPublic: true,
        tableauUrl: sanitizeText(tableauUrl, 500),
        lookerStudioUrl: sanitizeText(lookerUrl, 500),
        googleSheetsCsvUrl: sanitizeText(sheetsUrl, 500),
        colabNotebookUrl: sanitizeText(colabUrl, 500),
        notesAr: sanitizeText(notesAr || 'تكامل مباشر مع مركز البيانات', 500),
        notesEn: sanitizeText(notesEn || 'Direct Data Hub integration', 500),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(isAr ? 'تم حفظ روابط مركز البيانات بنجاح.' : 'Data Hub settings saved.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appSettings/dataHub');
    }
  };

  const pendingCount = registrations.filter((r) => r.status === 'pending').length;

  return (
    <section
      id="super-admin-section"
      className={
        embedded
          ? 'bg-[#052E1C] text-white rounded-2xl p-5 sm:p-6 border border-emerald-500/30 shadow-xs'
          : 'py-12 bg-[#052E1C] text-white border-t border-emerald-500/30'
      }
    >
      <div
        className={
          embedded
            ? 'space-y-5'
            : 'max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isAr
                  ? 'لوحة الإدارة العليا المحمية · a.r.r.orroro@gmail.com'
                  : 'Protected Super Admin Console · a.r.r.orroro@gmail.com'}
              </span>
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              {isAr
                ? 'اعتماد المزارعين والصيدليات وإدارة البيانات الوطنية'
                : 'Farmer & Pharmacy Approvals & Data Governance'}
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5 bg-white/10 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('registrations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'registrations' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? `طلبات الاعتماد (${pendingCount})` : `Approvals (${pendingCount})`}
            </button>
            <button
              type="button"
              onClick={() => setTab('market')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'market' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? 'السوق المباشر' : 'Market'}
            </button>
            <button
              type="button"
              onClick={() => setTab('alerts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'alerts' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? 'بث تنبيه 🔔' : 'Send Alert'}
            </button>
            <button
              type="button"
              onClick={() => setTab('datahub')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'datahub' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? 'روابط البيانات' : 'Data Hub URLs'}
            </button>
            <button
              type="button"
              onClick={() => setTab('chats')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'chats' ? 'gloss-emerald text-white' : 'text-white/75'
              }`}
            >
              {isAr ? `المحادثات (${chatThreads.length})` : `Chats (${chatThreads.length})`}
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mb-5 p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-100">
            {statusMsg}
          </div>
        )}

        {/* TAB: REGISTRATIONS APPROVAL */}
        {tab === 'registrations' && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 overflow-x-auto">
            {registrations.length === 0 ? (
              <p className="text-sm text-white/70">
                {isAr ? 'لا توجد طلبات مسجلة حالياً.' : 'No registration applications yet.'}
              </p>
            ) : (
              <table className="w-full text-start text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-white/15 text-emerald-200">
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم' : 'Name'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الدور' : 'Role'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'المحافظة والعنوان' : 'Location'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الهاتف' : 'Phone'}</th>
                    <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {registrations.map((reg) => {
                    const g = getGovernorateById(reg.governorateId);
                    return (
                      <tr key={reg.id}>
                        <td className="py-3 px-3 font-bold">
                          <div>{reg.fullName}</div>
                          <div className="text-[11px] text-white/60">{reg.cropOrSpecialty}</div>
                        </td>
                        <td className="py-3 px-3">
                          {reg.entityType === 'pharmacy'
                            ? isAr
                              ? 'صيدلية زراعية'
                              : 'Pharmacy'
                            : isAr
                              ? 'مزارع'
                              : 'Farmer'}
                        </td>
                        <td className="py-3 px-3">
                          {isAr ? g.nameAr : g.nameEn} · {reg.localityAddress}
                        </td>
                        <td className="py-3 px-3 font-mono-tabular">{reg.phone}</td>
                        <td className="py-3 px-3 font-bold">
                          {reg.status === 'approved'
                            ? isAr
                              ? 'معتمد'
                              : 'Approved'
                            : reg.status === 'rejected'
                              ? isAr
                                ? 'مرفوض'
                                : 'Rejected'
                              : isAr
                                ? 'معلق'
                                : 'Pending'}
                        </td>
                        <td className="py-3 px-3 text-end">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleApproveRegistration(reg)}
                              className="px-3 py-1.5 rounded-lg gloss-emerald text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isAr ? 'اعتماد' : 'Approve'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRejectRegistration(reg)}
                              className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{isAr ? 'رفض' : 'Reject'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB: MARKET MODERATION */}
        {tab === 'market' && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3">
            {marketListings.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm">
                    {item.sellerName} · {item.crop} ({item.quantityTons} {isAr ? 'طن' : 'T'})
                  </div>
                  <div className="text-xs text-white/70">
                    {item.pricePerTon} · {item.isApproved ? (isAr ? 'منشور' : 'Approved') : (isAr ? 'بانتظار الموافقة' : 'Pending')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleMarketApproval(item)}
                    className="px-3 py-1.5 rounded-lg gloss-emerald text-xs font-bold cursor-pointer"
                  >
                    {item.isApproved ? (isAr ? 'إخفاء' : 'Unpublish') : (isAr ? 'اعتماد ونشر' : 'Approve')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMarketListing(item.id)}
                    className="p-2 rounded-lg bg-red-500/20 text-red-200 cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB: BROADCAST ALERTS */}
        {tab === 'alerts' && (
          <form
            onSubmit={handleSendBroadcastAlert}
            className="bg-white/5 border border-white/10 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <select
              value={alertGov}
              onChange={(e) => setAlertGov(e.target.value)}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            >
              <option value="all">{isAr ? 'كافة المحافظات (14)' : 'All 14 Governorates'}</option>
              {SYRIA_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
            <select
              value={alertSev}
              onChange={(e) => setAlertSev(e.target.value as 'info' | 'warning' | 'alert' | 'success')}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            >
              <option value="warning">{isAr ? 'تنبيه وقائي' : 'Preventive Warning'}</option>
              <option value="alert">{isAr ? 'تحذير مناخي عاجل' : 'Urgent Climate Alert'}</option>
              <option value="info">{isAr ? 'تحديث بيانات' : 'Info Update'}</option>
              <option value="success">{isAr ? 'إشعار اعتماد' : 'Approval Notice'}</option>
            </select>
            <input
              required
              value={alertTitleAr}
              onChange={(e) => setAlertTitleAr(e.target.value)}
              placeholder={isAr ? 'عنوان التنبيه بالعربية' : 'Alert Title (Arabic)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            />
            <input
              value={alertTitleEn}
              onChange={(e) => setAlertTitleEn(e.target.value)}
              placeholder={isAr ? 'عنوان التنبيه بالإنجليزية' : 'Alert Title (English)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white"
            />
            <textarea
              required
              rows={3}
              value={alertBodyAr}
              onChange={(e) => setAlertBodyAr(e.target.value)}
              placeholder={isAr ? 'نص الإشعار بالعربية...' : 'Alert Body (Arabic)...'}
              className="p-3 rounded-lg bg-[#042316] border border-white/20 text-sm text-white sm:col-span-2"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2.5 px-5 rounded-lg gloss-emerald text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <BellPlus className="w-4 h-4" />
              <span>{isAr ? 'بث التنبيه الفوري الآن' : 'Broadcast Real-Time Alert'}</span>
            </button>
          </form>
        )}

        {/* TAB: DATA HUB CONFIGURATION */}
        {tab === 'datahub' && (
          <form
            onSubmit={handleSaveDataHub}
            className="bg-white/5 border border-white/10 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Google Looker Studio Embed URL</label>
              <input
                value={lookerUrl}
                onChange={(e) => setLookerUrl(e.target.value)}
                placeholder="https://lookerstudio.google.com/embed/reporting/..."
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Tableau Embed URL</label>
              <input
                value={tableauUrl}
                onChange={(e) => setTableauUrl(e.target.value)}
                placeholder="https://public.tableau.com/views/..."
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Google Sheets CSV URL</label>
              <input
                value={sheetsUrl}
                onChange={(e) => setSheetsUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/.../pub?output=csv"
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-emerald-200 mb-1">Google Colab Notebook URL</label>
              <input
                value={colabUrl}
                onChange={(e) => setColabUrl(e.target.value)}
                placeholder="https://colab.research.google.com/drive/..."
                className="w-full h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs font-mono-tabular text-white"
              />
            </div>
            <input
              value={notesAr}
              onChange={(e) => setNotesAr(e.target.value)}
              placeholder={isAr ? 'ملاحظات التكامل بالعربية' : 'Integration notes (Arabic)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
            />
            <input
              value={notesEn}
              onChange={(e) => setNotesEn(e.target.value)}
              placeholder={isAr ? 'ملاحظات التكامل بالإنجليزية' : 'Integration notes (English)'}
              className="h-10 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white"
            />
            <button
              type="submit"
              className="sm:col-span-2 py-2.5 px-5 rounded-lg gloss-emerald text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Database className="w-4 h-4" />
              <span>{isAr ? 'حفظ إعدادات مركز البيانات' : 'Save Data Hub Configuration'}</span>
            </button>
          </form>
        )}

        {/* TAB: GUIDED CHAT INBOX */}
        {tab === 'chats' && (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3">
            {chatThreads.length === 0 ? (
              <p className="text-sm text-white/70">
                {isAr ? 'لا توجد محادثات واردة بعد.' : 'No chat inquiries yet.'}
              </p>
            ) : (
              chatThreads.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm">
                      {t.visitorName} · <span className="font-mono-tabular text-emerald-300">{t.visitorPhone}</span>
                    </div>
                    <div className="text-xs text-white/75 mt-0.5">
                      {t.subject} — {t.lastMessage}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenChatDrawer}
                    className="px-3.5 py-1.5 rounded-lg gloss-emerald text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'رد في الشات' : 'Reply in Chat'}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Presentation QR Code Generator (Admin Only) */}
        <div className="mt-6 bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR Code — https://sy-agri-climate-platform.pages.dev"
                  className="w-full h-full object-contain"
                />
              ) : (
                <QrCode className="w-8 h-8 text-[#052E1C]" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-1">
                <QrCode className="w-4 h-4" />
                <span>
                  {isAr ? 'رمز QR عالي الدقة للعرض التقديمي' : 'High-Res Presentation QR Code'}
                </span>
              </div>
              <div className="text-xs font-mono-tabular text-white/90 break-all">
                {PRESENTATION_URL}
              </div>
              <div className="text-[11px] text-white/65 font-mono-tabular mt-1">
                1024 × 1024 PNG · #000000 / #FFFFFF · sy-agri-qr.png
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="px-4 py-2.5 rounded-lg gloss-emerald text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>
              {isAr ? 'تحميل رمز QR للعرض التقديمي' : 'Download Presentation QR'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
