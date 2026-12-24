import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { MessageSquare, Phone, Send, UserCheck, X, ArrowRight, ArrowLeft, CheckCircle2, MapPin } from 'lucide-react';
import {
  ChatMessageRecord,
  ChatThreadRecord,
  Language,
  LocalConsultationRequest,
  MapMarkerRecord,
} from '../types';
import { SYRIA_GOVERNORATES, getGovernorateById } from '../data/syriaData';
import {
  OperationType,
  db,
  handleFirestoreError,
  handleSnapshotError,
  sanitizeText,
} from '../firebase';

type ConsultationServiceType = 'solar' | 'agronomy' | 'market' | 'support';

interface GuidedChatDrawerProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isSuperAdmin: boolean;
  onRequireSignIn: () => void;
  prefillTopic: 'agronomy' | 'market' | 'support';
  prefillServiceType?: ConsultationServiceType;
  prefillSubject: string;
  prefillDetails?: string;
  prefillTargetUid: string;
  selectedGovId: string;
  threads: ChatThreadRecord[];
  mapMarkers?: MapMarkerRecord[];
  initialThreadId?: string | null;
  hideVisitorPhone?: boolean;
  onSubmitLocalConsultation?: (
    req: Omit<LocalConsultationRequest, 'id' | 'status' | 'createdAtIso'>
  ) => void;
}

export const GuidedChatDrawer: React.FC<GuidedChatDrawerProps> = ({
  lang,
  isOpen,
  onClose,
  user,
  isSuperAdmin,
  onRequireSignIn,
  prefillTopic,
  prefillServiceType,
  prefillSubject,
  prefillDetails = '',
  prefillTargetUid,
  selectedGovId,
  threads,
  mapMarkers = [],
  initialThreadId = null,
  hideVisitorPhone = false,
  onSubmitLocalConsultation,
}) => {
  const isAr = lang === 'ar';
  const [activeThreadId, setActiveThreadId] = useState<string | null>(initialThreadId);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);

  // Mandatory Pre-Chat Gate State (Name & Phone required before opening conversation)
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [govId, setGovId] = useState(selectedGovId);
  const resolvedPrefillServiceType: ConsultationServiceType =
    prefillServiceType || prefillTopic;

  const [targetEngineerUid, setTargetEngineerUid] = useState(prefillTargetUid || 'support_admin');
  const [serviceType, setServiceType] = useState<ConsultationServiceType>(
    resolvedPrefillServiceType
  );
  const [subject, setSubject] = useState(prefillSubject);
  const [details, setDetails] = useState(prefillDetails ? prefillDetails.slice(0, 400) : '');
  const [creating, setCreating] = useState(false);
  const [localSuccess, setLocalSuccess] = useState(false);

  const [msgInput, setMsgInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setGovId(selectedGovId);
  }, [selectedGovId]);

  useEffect(() => {
    setTargetEngineerUid(prefillTargetUid || 'support_admin');
  }, [prefillTargetUid]);

  useEffect(() => {
    if (initialThreadId) {
      setActiveThreadId(initialThreadId);
    }
  }, [initialThreadId]);

  useEffect(() => {
    if (!isOpen) return;
    setServiceType(resolvedPrefillServiceType);
    setSubject(prefillSubject);
    setDetails(prefillDetails ? prefillDetails.slice(0, 400) : '');
    setTargetEngineerUid(prefillTargetUid || 'support_admin');
    setLocalSuccess(false);
    if ((prefillSubject || prefillDetails) && !initialThreadId) {
      setActiveThreadId(null);
    }
  }, [
    isOpen,
    resolvedPrefillServiceType,
    prefillSubject,
    prefillDetails,
    prefillTargetUid,
    initialThreadId,
  ]);

  useEffect(() => {
    if (!isOpen || !activeThreadId || !user) {
      setMessages([]);
      return;
    }
    const msgPath = `chatThreads/${activeThreadId}/messages`;
    const q = query(collection(db, msgPath), orderBy('createdAt', 'asc'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessageRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessageRecord, 'id'>),
        }));
        setMessages(list);
        setTimeout(() => {
          scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
        }, 60);
      },
      (error) => {
        handleSnapshotError(error, OperationType.LIST, msgPath);
      }
    );
    return unsub;
  }, [isOpen, activeThreadId, user]);

  if (!isOpen) return null;

  const activeThread = threads.find((t) => t.id === activeThreadId) || null;

  const isSolarMode = serviceType === 'solar';
  const firestoreTopic: 'agronomy' | 'market' | 'support' =
    isSolarMode ? 'agronomy' : serviceType;

  const govEngineers = mapMarkers.filter((m) =>
    isSolarMode
      ? m.entityType === 'solar_provider' && m.governorateId === govId
      : (m.entityType === 'pharmacy' || m.entityType === 'engineer') &&
        m.governorateId === govId
  );

  const handleStartGuidedConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (visitorName.trim().length < 2 || visitorPhone.trim().length < 6) return;

    const gov = getGovernorateById(govId);
    const baseSubject =
      subject.trim() ||
      (isSolarMode
        ? isAr
          ? 'استشارة مهندس طاقة شمسية'
          : 'Solar Engineer Consultation'
        : serviceType === 'agronomy'
          ? isAr
            ? 'استشارة زراعية للمهندس'
            : 'Agronomy Consultation'
          : serviceType === 'market'
            ? isAr
              ? 'تفاوض سوق مباشر'
              : 'Direct Market Negotiation'
            : isAr
              ? 'دعم المنصة'
              : 'Platform Support');

    const taggedSubject = baseSubject.includes(gov.nameAr) || baseSubject.includes(gov.nameEn)
      ? baseSubject
      : `[${isAr ? gov.nameAr : gov.nameEn}] ${baseSubject}`;

    const defaultDetailsText = isSolarMode
      ? isAr
        ? 'طلب استشارة منظومة طاقة شمسية ELSO'
        : 'ELSO solar system consultation request'
      : isAr
        ? 'طلب استشارة زراعية من المزارع'
        : 'Farmer consultation request';

    if (!user) {
      if (onSubmitLocalConsultation) {
        onSubmitLocalConsultation({
          governorateId: gov.id,
          visitorName: sanitizeText(visitorName, 120),
          visitorPhone: sanitizeText(visitorPhone, 32),
          topic: firestoreTopic,
          subject: sanitizeText(taggedSubject, 160),
          details: sanitizeText(details || defaultDetailsText, 400),
        });
        setLocalSuccess(true);
        setDetails('');
      } else {
        onRequireSignIn();
      }
      return;
    }

    setCreating(true);
    const path = 'chatThreads';
    const initialSubject = sanitizeText(taggedSubject, 160) || 'Consultation';
    const initialSummary = sanitizeText(
      details ||
        (isSolarMode
          ? isAr
            ? 'تم إرسال طلب الاستشارة لفريق مهندسي الطاقة الشمسية المعتمدين'
            : 'Consultation request submitted to certified solar engineers'
          : isAr
            ? 'تم إرسال طلب الاستشارة للمهندس'
            : 'Consultation request submitted'),
      400
    );

    try {
      const ref = await addDoc(collection(db, path), {
        creatorUid: user.uid,
        targetOwnerUid: sanitizeText(targetEngineerUid || 'support_admin', 128),
        visitorName: sanitizeText(visitorName, 120),
        visitorPhone: sanitizeText(visitorPhone, 32),
        topic: firestoreTopic,
        subject: initialSubject,
        lastMessage: initialSummary,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (details.trim()) {
        await addDoc(collection(db, `chatThreads/${ref.id}/messages`), {
          senderUid: user.uid,
          senderName: sanitizeText(visitorName, 120),
          senderRole: 'farmer',
          text: sanitizeText(details, 1000),
          createdAt: serverTimestamp(),
        });
      }
      setDetails('');
      setActiveThreadId(ref.id);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setCreating(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeThreadId || !msgInput.trim()) return;
    setSending(true);
    const cleanText = sanitizeText(msgInput, 1000);
    const msgPath = `chatThreads/${activeThreadId}/messages`;
    const threadPath = `chatThreads/${activeThreadId}`;
    try {
      await addDoc(collection(db, msgPath), {
        senderUid: user.uid,
        senderName: sanitizeText(
          isSuperAdmin
            ? isAr
              ? 'المشرفة العليا'
              : 'Super Admin'
            : activeThread?.visitorName || user.displayName || 'User',
          120
        ),
        senderRole: isSuperAdmin ? 'admin' : 'visitor',
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chatThreads', activeThreadId), {
        lastMessage: sanitizeText(cleanText, 400),
        updatedAt: serverTimestamp(),
      });
      setMsgInput('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${msgPath} / ${threadPath}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#052E1C]/50 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-md bg-[#FBF9F5] h-full shadow-2xl border-s border-[#052E1C]/15 flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 deep-forest-surface text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {activeThread && (
              <button
                type="button"
                onClick={() => setActiveThreadId(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                aria-label="Back"
              >
                {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              </button>
            )}
            <div>
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-300" />
                <span>{isAr ? 'الشات الداخلي الموجه' : 'Guided Internal Chat'}</span>
              </h3>
              <p className="text-[11px] text-emerald-200/80">
                {activeThread
                  ? hideVisitorPhone
                    ? activeThread.visitorName
                    : `${activeThread.visitorName} · ${activeThread.visitorPhone}`
                  : isAr
                    ? 'استشارات زراعية وتفاوض سوق مباشر'
                    : 'Agronomy & Direct Market Negotiation'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {!activeThread ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {/* Guided Pre-Chat Form: Requires Name & Phone Before Opening Chat */}
            <form
              onSubmit={handleStartGuidedConversation}
              className="bg-white border border-[#052E1C]/10 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <UserCheck className="w-4 h-4" />
                <span>
                  {isAr
                    ? 'يرجى إدخال الاسم ورقم الهاتف قبل فتح المحادثة'
                    : 'Please provide your Name & Phone before opening chat'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                </label>
                <input
                  required
                  autoComplete="off"
                  minLength={2}
                  maxLength={120}
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: شركة الساحل للتجارة / مزرعة النور'
                      : 'e.g. Al-Sahel Trading Co. / Al-Nour Farm'
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'رقم الهاتف للتواصل *' : 'Phone Number *'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#052E1C]/45 absolute top-3 start-3" />
                  <input
                    required
                    minLength={6}
                    maxLength={32}
                    value={visitorPhone}
                    onChange={(e) => setVisitorPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-10 ps-9 pe-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm font-mono-tabular focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      {isAr ? 'المحافظة' : 'Governorate'}
                    </span>
                  </label>
                  <select
                    value={govId}
                    onChange={(e) => setGovId(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold"
                  >
                    {SYRIA_GOVERNORATES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {isAr ? g.nameAr : g.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'توجيه الطلب إلى' : 'Assign To'}
                  </label>
                  <select
                    value={targetEngineerUid}
                    onChange={(e) => setTargetEngineerUid(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold"
                  >
                    <option value="support_admin">
                      {isSolarMode
                        ? isAr
                          ? 'فريق مهندسي الطاقة الشمسية المعتمدين'
                          : 'Certified Solar Engineers Team'
                        : isAr
                          ? 'فريق المهندسين المناوبين'
                          : 'On-Duty Engineering Desk'}
                    </option>
                    {govEngineers.map((eng) => (
                      <option key={eng.id} value={eng.ownerUid}>
                        {eng.displayName} ({eng.crop})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'نوع المحادثة' : 'Topic'}
                  </label>
                  <select
                    value={serviceType}
                    onChange={(e) =>
                      setServiceType(e.target.value as ConsultationServiceType)
                    }
                    className="w-full h-10 px-2.5 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs font-bold"
                  >
                    <option value="solar">
                      {isAr ? 'استشارة مهندس طاقة شمسية' : 'Solar Engineer Consult'}
                    </option>
                    <option value="agronomy">
                      {isAr ? 'استشارة مهندس زراعي' : 'Engineer Consult'}
                    </option>
                    <option value="market">{isAr ? 'سوق الربط المباشر' : 'Market Deal'}</option>
                    <option value="support">{isAr ? 'دعم المنصة' : 'Support'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#052E1C] mb-1">
                    {isAr ? 'الموضوع' : 'Subject'}
                  </label>
                  <input
                    maxLength={160}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={isAr ? 'المحصول أو الخدمة' : 'Crop or inquiry'}
                    className="w-full h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#052E1C] mb-1">
                  {isAr ? 'تفاصيل الاستشارة أو الحالة الميدانية' : 'Field Consultation Details'}
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اذكر المحصول، عمر النبات، أو تفاصيل مضخة/منظومة الطاقة الشمسية...'
                      : 'Describe your crop, field symptom, or solar pumping sizing question...'
                  }
                  className="w-full p-2.5 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>

              {localSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    {isSolarMode
                      ? isAr
                        ? 'تم تسجيل طلب الاستشارة لفريق مهندسي الطاقة الشمسية المعتمدين في هذه المحافظة. يمكنك أيضاً تسجيل الدخول بحساب Google للمراسلة الفورية.'
                        : 'Consultation request recorded for the certified solar engineers team in this governorate. You can also sign in with Google for live chat.'
                      : isAr
                        ? 'تم تسجيل طلب الاستشارة للمهندس بنجاح في هذه المحافظة. يمكنك أيضاً تسجيل الدخول بحساب Google للمراسلة الفورية.'
                        : 'Consultation request recorded for the governorate engineer. You can also sign in with Google for live chat.'}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={creating}
                className="w-full py-2.5 px-4 rounded-lg gloss-emerald text-white text-xs font-bold cursor-pointer"
              >
                {creating
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Submitting...'
                  : user
                    ? isAr
                      ? 'إرسال طلب الاستشارة وبدء المحادثة'
                      : 'Send Request & Open Chat'
                    : isAr
                      ? 'إرسال طلب الاستشارة للمهندس'
                      : 'Send Consultation Request'}
              </button>

              {!user && (
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="w-full py-2 px-4 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] hover:border-emerald-600 text-[#052E1C] text-xs font-bold cursor-pointer"
                >
                  {isAr
                    ? 'أو تسجيل الدخول بحساب Google للمحادثة المباشرة السحابية'
                    : 'Or Sign In with Google for Cloud Live Chat'}
                </button>
              )}
            </form>

            {/* Previous Threads List */}
            {user && threads.length > 0 && (
              <div>
                <h4 className="text-xs font-bold text-[#052E1C]/70 mb-2.5">
                  {isAr ? 'المحادثات النشطة' : 'Active Conversations'}
                </h4>
                <div className="space-y-2.5">
                  {threads.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveThreadId(t.id)}
                      className="w-full text-start p-3.5 rounded-xl bg-white border border-[#052E1C]/10 hover:border-emerald-600 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#052E1C]">{t.subject}</span>
                        {!hideVisitorPhone && (
                          <span className="font-mono-tabular text-emerald-700">
                            {t.visitorPhone}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#052E1C]/65 mt-1 truncate">
                        {t.visitorName} · {t.lastMessage}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Live Thread Conversation */
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-600/20 text-xs text-emerald-950">
                <div className="font-bold">{activeThread.subject}</div>
                <div className="mt-0.5 text-[#052E1C]/75">
                  {hideVisitorPhone
                    ? activeThread.visitorName
                    : `${activeThread.visitorName} · ${activeThread.visitorPhone}`}
                </div>
              </div>

              {messages.length === 0 ? (
                <p className="text-center text-xs text-[#052E1C]/60 py-8">
                  {isAr
                    ? 'أرسل رسالتك الأولى أدناه وسيتم إشعار الطرف المختص فوراً.'
                    : 'Send your first message below to connect immediately.'}
                </p>
              ) : (
                messages.map((m) => {
                  const isMine = m.senderUid === user?.uid;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[10px] text-[#052E1C]/60 mb-0.5 px-1">
                        {m.senderName}
                      </span>
                      <div
                        className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                          isMine
                            ? 'gloss-emerald text-white rounded-be-sm'
                            : 'bg-white border border-[#052E1C]/10 text-[#052E1C] rounded-bs-sm'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="p-3 bg-white border-t border-[#052E1C]/10 flex items-center gap-2"
            >
              <input
                value={msgInput}
                onChange={(e) => setMsgInput(e.target.value)}
                maxLength={1000}
                placeholder={isAr ? 'اكتب رسالتك هنا...' : 'Type your message...'}
                className="flex-1 h-10 px-3 rounded-lg border border-[#052E1C]/20 bg-[#FBF9F5] text-sm focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                disabled={sending || !msgInput.trim()}
                className="h-10 px-4 rounded-lg gloss-emerald text-white font-bold flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
