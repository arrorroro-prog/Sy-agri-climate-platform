import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  Eraser,
  FileSignature,
  FileText,
  Loader2,
  MessageCircle,
  PenTool,
  Printer,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BrokerageContractRecord,
  BrokerageContractTarget,
  Language,
} from '../types';
import { OperationType, auth, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import { getDamascusDateStamp } from '../utils/csvExport';

interface BrokerageContractModalProps {
  isOpen: boolean;
  lang: Language;
  target: BrokerageContractTarget | null;
  onClose: () => void;
  onSaved?: (contract: BrokerageContractRecord) => void;
  onStatusMessage?: (msg: string) => void;
}

const SAFE_SIGNATURE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_SIGNATURE_LEN = 120000;
const DEFAULT_COMMISSION_PCT = 2;

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateContractRef(): string {
  const year = getDamascusDateStamp().slice(0, 4);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const randomBytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(randomBytes);
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[randomBytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `ELSO-CTR-${year}-${suffix}`;
}

function buildAgreementText(params: {
  partyName: string;
  nationalId: string;
  cropOrItem: string;
  quantityText: string;
  priceText: string;
  commissionPct: number;
  commissionAmountText: string;
  signedDate: string;
}): string {
  const name = params.partyName.trim() || '....................';
  const nid = params.nationalId.trim() || '....................';
  const item = params.cropOrItem.trim() || '....................';
  const qty = params.quantityText.trim() || '....................';
  const price = params.priceText.trim() || '....................';
  const pct = Number.isFinite(params.commissionPct) && params.commissionPct > 0
    ? params.commissionPct
    : DEFAULT_COMMISSION_PCT;
  const commExtra = params.commissionAmountText.trim()
    ? ` (${params.commissionAmountText.trim()})`
    : '';

  return [
    `اتفاقية وساطة وتنسيق تجاري — منصة ELSO الزراعية`,
    `بتاريخ ${params.signedDate}، أقرّ أنا الموقع أدناه السيد/السادة: ${name}، حامل الرقم الوطني/السجل رقم: (${nid})، وبكامل الأهلية القانونية، بموافقتي والتزامي بتنفيذ الصفقة الخاصة بـ: ${item}، وبكمية: ${qty}، وبسعر متفق عليه: ${price}.`,
    `كما أقرّ صراحةً باستحقاق منصة ELSO لعمولة وساطة وتنسيق تجاري قدرها ${pct}% من قيمة البضاعة${commExtra}، وتُدفع نقداً أو بتحويل معتمد عند التحميل مباشرةً، ويُعدّ توقيعي الإلكتروني أدناه إقراراً وتوثيقاً ملزماً ببنود هذه الاتفاقية.`,
  ].join('\n\n');
}

function buildPrintableContractHtml(contract: {
  contractRef: string;
  partyName: string;
  nationalId: string;
  partyPhone: string;
  cropOrItem: string;
  quantityText: string;
  priceText: string;
  commissionPct: number;
  commissionAmountText: string;
  agreementText: string;
  signatureDataUrl: string;
  signedDate: string;
  signedAtIso: string;
}): string {
  const safeSig = SAFE_SIGNATURE_DATA_URL_RE.test(contract.signatureDataUrl)
    ? contract.signatureDataUrl
    : '';
  const paragraphs = contract.agreementText
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(contract.contractRef)} — عقد وساطة منصة ELSO</title>
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Tajawal", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      line-height: 1.75;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
      border: 2px solid #064e3b;
      border-radius: 14px;
      padding: 28px 32px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #064e3b;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .brand {
      font-size: 20px;
      font-weight: 800;
      color: #064e3b;
      margin: 0;
    }
    .sub {
      font-size: 12px;
      color: #475569;
      margin-top: 2px;
    }
    .meta {
      text-align: left;
      font-size: 12px;
      color: #0f172a;
      direction: ltr;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .badge {
      display: inline-block;
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #6ee7b7;
      border-radius: 999px;
      padding: 2px 10px;
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
      font-size: 13px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 9px 12px;
      text-align: right;
    }
    th {
      background: #f0fdf4;
      color: #064e3b;
      width: 28%;
      font-weight: 700;
    }
    .agreement {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-right: 4px solid #064e3b;
      border-radius: 8px;
      padding: 14px 18px;
      font-size: 13.5px;
      margin-bottom: 22px;
    }
    .agreement p { margin: 0 0 10px 0; }
    .agreement p:last-child { margin-bottom: 0; }
    .sig-row {
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      gap: 20px;
      margin-top: 20px;
    }
    .sig-box {
      flex: 1;
      border: 1px dashed #64748b;
      border-radius: 10px;
      padding: 12px 16px;
      text-align: center;
      min-height: 155px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .sig-title {
      font-size: 12px;
      font-weight: 700;
      color: #334155;
      margin-bottom: 8px;
    }
    .sig-img {
      max-width: 100%;
      max-height: 92px;
      object-fit: contain;
      margin: 0 auto;
    }
    .sig-foot {
      font-size: 11px;
      color: #475569;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
      margin-top: 8px;
    }
    .footer-note {
      margin-top: 18px;
      font-size: 10.5px;
      color: #64748b;
      text-align: center;
    }
    @media print {
      body { padding: 0; }
      .sheet { border-width: 1.5px; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="badge">عقد وساطة موثّق إلكترونياً</div>
        <h1 class="brand">منصة ELSO — للتوريد والوساطة الزراعية</h1>
        <div class="sub">ميثاق توثيق الصفقة وإقرار عمولة الوساطة (${escapeHtml(String(contract.commissionPct))}% عند التحميل)</div>
      </div>
      <div class="meta">
        <div><strong>Ref:</strong> ${escapeHtml(contract.contractRef)}</div>
        <div><strong>Date:</strong> ${escapeHtml(contract.signedDate)}</div>
        <div><strong>Commission:</strong> ${escapeHtml(String(contract.commissionPct))}%</div>
      </div>
    </div>

    <table>
      <tr><th>اسم الطرف المتعاقد</th><td>${escapeHtml(contract.partyName)}</td></tr>
      <tr><th>الرقم الوطني / السجل</th><td dir="ltr" style="text-align:right;font-family:monospace;">${escapeHtml(contract.nationalId)}</td></tr>
      ${contract.partyPhone ? `<tr><th>رقم التواصل</th><td dir="ltr" style="text-align:right;font-family:monospace;">${escapeHtml(contract.partyPhone)}</td></tr>` : ''}
      <tr><th>المحصول / البضاعة</th><td>${escapeHtml(contract.cropOrItem)}</td></tr>
      <tr><th>الكمية</th><td>${escapeHtml(contract.quantityText)}</td></tr>
      <tr><th>السعر المتفق عليه</th><td>${escapeHtml(contract.priceText)}</td></tr>
      <tr><th>عمولة منصة ELSO</th><td><strong>${escapeHtml(String(contract.commissionPct))}% تُدفع عند التحميل</strong>${contract.commissionAmountText ? ` — ${escapeHtml(contract.commissionAmountText)}` : ''}</td></tr>
    </table>

    <div class="agreement">${paragraphs}</div>

    <div class="sig-row">
      <div class="sig-box">
        <div class="sig-title">توقيع الطرف المُقرّ (إلكترونياً باللمس)</div>
        ${safeSig ? `<img class="sig-img" src="${safeSig}" alt="التوقيع الإلكتروني" />` : '<div style="height:80px;"></div>'}
        <div class="sig-foot">${escapeHtml(contract.partyName)} · الرقم الوطني: ${escapeHtml(contract.nationalId)}</div>
      </div>
      <div class="sig-box">
        <div class="sig-title">ختم وتوثيق مكتب التنسيق — منصة ELSO</div>
        <div style="margin:auto;color:#065f46;font-weight:800;font-size:15px;">✓ مُعتمد ومُؤرشف رقمياً</div>
        <div class="sig-foot" dir="ltr">${escapeHtml(contract.contractRef)} · ${escapeHtml(contract.signedDate)}</div>
      </div>
    </div>

    <div class="footer-note">
      تم حفظ وتوثيق هذه النسخة رقمياً في قاعدة بيانات منصة ELSO بتاريخ ${escapeHtml(contract.signedAtIso.replace('T', ' ').slice(0, 19))}.
    </div>
  </div>
</body>
</html>`;
}

function exportCompactSignature(sourceCanvas: HTMLCanvasElement): string {
  const maxW = 480;
  const maxH = 170;
  const ratio = Math.min(1, maxW / sourceCanvas.width, maxH / sourceCanvas.height);
  const w = Math.max(120, Math.round(sourceCanvas.width * ratio));
  const h = Math.max(60, Math.round(sourceCanvas.height * ratio));

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const pngUrl = out.toDataURL('image/png');
  if (pngUrl.length <= MAX_SIGNATURE_LEN && SAFE_SIGNATURE_DATA_URL_RE.test(pngUrl)) {
    return pngUrl;
  }
  const jpgUrl = out.toDataURL('image/jpeg', 0.85);
  if (jpgUrl.length <= MAX_SIGNATURE_LEN && SAFE_SIGNATURE_DATA_URL_RE.test(jpgUrl)) {
    return jpgUrl;
  }
  return out.toDataURL('image/jpeg', 0.65);
}

export const BrokerageContractModal: React.FC<BrokerageContractModalProps> = ({
  isOpen,
  lang,
  target,
  onClose,
  onSaved,
  onStatusMessage,
}) => {
  const isAr = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [loadingExisting, setLoadingExisting] = useState(false);
  const [savedContract, setSavedContract] = useState<BrokerageContractRecord | null>(null);
  const [editingMode, setEditingMode] = useState(true);

  const [partyName, setPartyName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [cropOrItem, setCropOrItem] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [commissionAmountText, setCommissionAmountText] = useState('');
  const [commissionPct, setCommissionPct] = useState<number>(DEFAULT_COMMISSION_PCT);
  const [hasStroke, setHasStroke] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const todayStamp = useMemo(() => getDamascusDateStamp(), [isOpen]);

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(240, Math.round(rect.width || 440));
    const cssHeight = 160;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cssWidth, cssHeight);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Subtle signature baseline guide
    ctx.save();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(20, cssHeight - 30);
    ctx.lineTo(cssWidth - 20, cssHeight - 30);
    ctx.stroke();
    ctx.restore();
    setHasStroke(false);
  }, []);

  useEffect(() => {
    if (!isOpen || !target) return;
    setErrorMsg('');
    setSavedContract(null);
    setPartyName(target.partyName || '');
    setNationalId('');
    setPartyPhone(target.partyPhone || '');
    setCropOrItem(target.cropOrItem || '');
    setQuantityText(target.quantityText || '');
    setPriceText(target.priceText || '');
    setCommissionAmountText(target.commissionAmountText || '');
    setCommissionPct(
      typeof target.commissionPct === 'number' &&
        Number.isFinite(target.commissionPct) &&
        target.commissionPct >= 0.1 &&
        target.commissionPct <= 100
        ? target.commissionPct
        : DEFAULT_COMMISSION_PCT
    );
    setEditingMode(true);

    let cancelled = false;
    setLoadingExisting(true);
    void getDocs(
      query(
        collection(db, 'brokerageContracts'),
        where('sourceId', '==', target.sourceId),
        limit(1)
      )
    )
      .then((snap) => {
        if (cancelled) return;
        if (!snap.empty) {
          const d = snap.docs[0];
          const data = d.data() as Omit<BrokerageContractRecord, 'id'>;
          const record: BrokerageContractRecord = { id: d.id, ...data };
          setSavedContract(record);
          setPartyName(record.partyName);
          setNationalId(record.nationalId);
          setPartyPhone(record.partyPhone);
          setCropOrItem(record.cropOrItem);
          setQuantityText(record.quantityText);
          setPriceText(record.priceText);
          setCommissionPct(record.commissionPct || DEFAULT_COMMISSION_PCT);
          setCommissionAmountText(record.commissionAmountText);
          setEditingMode(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          handleFirestoreError(err, OperationType.LIST, 'brokerageContracts');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingExisting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, target]);

  useEffect(() => {
    if (!isOpen || !editingMode || loadingExisting) return;
    const id = window.requestAnimationFrame(() => initCanvas());
    return () => window.cancelAnimationFrame(id);
  }, [isOpen, editingMode, loadingExisting, initCanvas]);

  const liveAgreementText = useMemo(
    () =>
      buildAgreementText({
        partyName,
        nationalId,
        cropOrItem,
        quantityText,
        priceText,
        commissionPct,
        commissionAmountText,
        signedDate: savedContract && !editingMode ? savedContract.signedDate : todayStamp,
      }),
    [partyName, nationalId, cropOrItem, quantityText, priceText, commissionPct, commissionAmountText, savedContract, editingMode, todayStamp]
  );

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPointerPos(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleClearCanvas = () => {
    initCanvas();
  };

  const handleApproveAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setErrorMsg('');

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setErrorMsg(isAr ? 'يرجى تسجيل الدخول بحساب المشرفة العليا أولاً.' : 'Please sign in as Super Admin.');
      return;
    }

    const cleanParty = sanitizeText(partyName, 120);
    const cleanNationalId = sanitizeText(nationalId, 32);
    const cleanPhone = sanitizeText(partyPhone, 32);
    const cleanCrop = sanitizeText(cropOrItem, 160);
    const cleanQty = sanitizeText(quantityText, 80);
    const cleanPrice = sanitizeText(priceText, 120);
    const cleanCommAmt = sanitizeText(commissionAmountText, 120);

    if (cleanParty.length < 2) {
      setErrorMsg(isAr ? 'يرجى إدخال اسم الطرف المتعاقد.' : 'Enter party name.');
      return;
    }
    if (cleanNationalId.length < 5) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الرقم الوطني / رقم السجل (5 خانات على الأقل).'
          : 'Enter a valid national ID (min 5 characters).'
      );
      return;
    }
    if (!hasStroke || !canvasRef.current) {
      setErrorMsg(
        isAr
          ? 'يرجى التوقيع باللمس أو بالماوس داخل مربع التوقيع قبل الاعتماد.'
          : 'Please sign inside the signature pad before approving.'
      );
      return;
    }

    const signatureDataUrl = exportCompactSignature(canvasRef.current);
    if (!signatureDataUrl || !SAFE_SIGNATURE_DATA_URL_RE.test(signatureDataUrl) || signatureDataUrl.length > MAX_SIGNATURE_LEN) {
      setErrorMsg(
        isAr
          ? 'تعذّر معالجة صورة التوقيع. يرجى مسح المربع وإعادة التوقيع.'
          : 'Could not process signature image. Clear and try again.'
      );
      return;
    }

    const effectivePct =
      Number.isFinite(commissionPct) && commissionPct >= 0.1 && commissionPct <= 100
        ? commissionPct
        : DEFAULT_COMMISSION_PCT;
    const nowIso = new Date().toISOString();
    const signedDate = getDamascusDateStamp();
    const agreementText = sanitizeText(
      buildAgreementText({
        partyName: cleanParty,
        nationalId: cleanNationalId,
        cropOrItem: cleanCrop,
        quantityText: cleanQty,
        priceText: cleanPrice,
        commissionPct: effectivePct,
        commissionAmountText: cleanCommAmt,
        signedDate,
      }),
      2000
    );

    setSaving(true);
    try {
      if (savedContract) {
        const updatedFields = {
          partyName: cleanParty,
          nationalId: cleanNationalId,
          partyPhone: cleanPhone,
          cropOrItem: cleanCrop,
          quantityText: cleanQty,
          priceText: cleanPrice,
          commissionPct: effectivePct,
          commissionAmountText: cleanCommAmt,
          agreementText,
          signatureDataUrl,
          signedDate,
          signedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, 'brokerageContracts', savedContract.id), updatedFields);
        const nextRecord: BrokerageContractRecord = {
          ...savedContract,
          ...updatedFields,
        };
        setSavedContract(nextRecord);
        setEditingMode(false);
        onSaved?.(nextRecord);
        onStatusMessage?.(
          isAr
            ? `تم تحديث وتوثيق عقد الوساطة (${nextRecord.contractRef}) مع التوقيع الإلكتروني.`
            : `Updated and saved signed contract (${nextRecord.contractRef}).`
        );
      } else {
        const contractRef = generateContractRef();
        const payload = {
          contractRef,
          sourceType: target.sourceType,
          sourceId: sanitizeText(target.sourceId, 128),
          partyName: cleanParty,
          nationalId: cleanNationalId,
          partyPhone: cleanPhone,
          cropOrItem: cleanCrop,
          quantityText: cleanQty,
          priceText: cleanPrice,
          commissionPct: effectivePct,
          commissionAmountText: cleanCommAmt,
          agreementText,
          signatureDataUrl,
          signedDate,
          signedAtIso: nowIso,
          createdByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        const ref = await addDoc(collection(db, 'brokerageContracts'), payload);
        const createdRecord: BrokerageContractRecord = {
          id: ref.id,
          ...payload,
        };
        setSavedContract(createdRecord);
        setEditingMode(false);
        onSaved?.(createdRecord);
        onStatusMessage?.(
          isAr
            ? `تم اعتماد وتوثيق عقد الوساطة (${contractRef}) وحفظ التوقيع الإلكتروني بنجاح.`
            : `Approved and saved signed contract (${contractRef}).`
        );
      }
    } catch (err) {
      handleFirestoreError(err, savedContract ? OperationType.UPDATE : OperationType.CREATE, 'brokerageContracts');
      setErrorMsg(
        isAr
          ? 'تعذّر حفظ العقد في قاعدة البيانات. تحقق من الصلاحيات وحاول مجدداً.'
          : 'Could not save contract. Verify permissions and try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePrintContract = () => {
    if (!savedContract) return;
    const html = buildPrintableContractHtml(savedContract);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.srcdoc = html;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        handleDownloadHtmlContract();
      } finally {
        window.setTimeout(() => {
          iframe.remove();
        }, 1200);
      }
    };
    document.body.appendChild(iframe);
  };

  const handleDownloadHtmlContract = () => {
    if (!savedContract) return;
    const html = buildPrintableContractHtml(savedContract);
    const blob = new Blob(['\uFEFF', html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${savedContract.contractRef}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onStatusMessage?.(
      isAr
        ? `تم تحميل ملف العقد (${savedContract.contractRef}.html) الجاهز للطباعة أو الحفظ كـ PDF.`
        : `Downloaded printable contract ${savedContract.contractRef}.html.`
    );
  };

  const handleShareContract = async () => {
    if (!savedContract) return;
    const summaryText = [
      `عقد وساطة موثّق — منصة ELSO`,
      `المرجع: ${savedContract.contractRef}`,
      `الطرف: ${savedContract.partyName}`,
      `الرقم الوطني: ${savedContract.nationalId}`,
      `البضاعة: ${savedContract.cropOrItem}`,
      `الكمية: ${savedContract.quantityText}`,
      `السعر: ${savedContract.priceText}`,
      `عمولة منصة ELSO: ${savedContract.commissionPct}% تُدفع عند التحميل${savedContract.commissionAmountText ? ` (${savedContract.commissionAmountText})` : ''}`,
      `تاريخ التوقيع: ${savedContract.signedDate}`,
    ].join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const html = buildPrintableContractHtml(savedContract);
        const file = new File([html], `${savedContract.contractRef}.html`, {
          type: 'text/html;charset=utf-8',
        });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `عقد وساطة ${savedContract.contractRef}`,
            text: summaryText,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: `عقد وساطة ${savedContract.contractRef}`,
          text: summaryText,
        });
        return;
      } catch {
        // User cancelled or share unsupported — fall back silently
      }
    }

    handleDownloadHtmlContract();
  };

  if (!isOpen || !target) return null;

  const waSummary = savedContract
    ? buildWhatsAppUrl(
        savedContract.partyPhone || '',
        [
          `توثيق عقد وساطة — منصة ELSO ✅`,
          `رقم العقد: ${savedContract.contractRef}`,
          `الطرف: ${savedContract.partyName} (الرقم الوطني: ${savedContract.nationalId})`,
          `البضاعة والكمية: ${savedContract.cropOrItem} — ${savedContract.quantityText}`,
          `السعر: ${savedContract.priceText}`,
          `عمولة المنصة: ${savedContract.commissionPct}% تُدفع عند التحميل${savedContract.commissionAmountText ? ` (${savedContract.commissionAmountText})` : ''}`,
          `تاريخ الاعتماد: ${savedContract.signedDate}`,
        ].join('\n')
      )
    : null;

  const safePreviewSig =
    savedContract && SAFE_SIGNATURE_DATA_URL_RE.test(savedContract.signatureDataUrl)
      ? savedContract.signatureDataUrl
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div
        className="w-full max-w-2xl bg-[#052E1C] border border-emerald-400/40 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#042316] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <FileSignature className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">
                {isAr
                  ? 'عقد الوساطة والتوقيع الإلكتروني باللمس (ELSO)'
                  : 'Brokerage Contract & Touch Signature (ELSO)'}
              </span>
            </h3>
            <p className="text-[11px] text-emerald-200/75 mt-0.5 truncate">
              {target.referenceLabel
                ? `${isAr ? 'المرجع المرتبط:' : 'Linked Ref:'} ${target.referenceLabel}`
                : isAr
                  ? `توثيق رقمي محمي مع إقرار عمولة المنصة ${commissionPct}% عند التحميل`
                  : `Protected digital record with ${commissionPct}% commission acknowledgment`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 text-white/75 cursor-pointer shrink-0"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {loadingExisting ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-emerald-200 text-xs">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{isAr ? 'جاري التحقق من وجود عقد موثّق...' : 'Checking for existing signed contract...'}</span>
            </div>
          ) : savedContract && !editingMode ? (
            <div className="space-y-4">
              {/* Saved Badge */}
              <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/45 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                  <div>
                    <div className="text-xs sm:text-sm font-extrabold text-white">
                      {isAr ? 'تم اعتماد وتوثيق العقد بنجاح' : 'Contract Approved & Documented'}
                    </div>
                    <div className="text-[11px] text-emerald-200/85 font-mono-tabular" dir="ltr">
                      {savedContract.contractRef} · {savedContract.signedDate}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isAr ? 'محفوظ في قاعدة البيانات' : 'Saved in Database'}</span>
                </span>
              </div>

              {/* Contract Summary Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#042316] border border-white/10">
                  <div className="text-white/55 text-[10px] font-bold">{isAr ? 'اسم الطرف' : 'Party Name'}</div>
                  <div className="text-white font-extrabold mt-0.5">{savedContract.partyName}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#042316] border border-white/10">
                  <div className="text-white/55 text-[10px] font-bold">{isAr ? 'الرقم الوطني' : 'National ID'}</div>
                  <div className="text-amber-200 font-mono-tabular font-extrabold mt-0.5" dir="ltr">
                    {savedContract.nationalId}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#042316] border border-white/10">
                  <div className="text-white/55 text-[10px] font-bold">{isAr ? 'المحصول / الكمية' : 'Item / Quantity'}</div>
                  <div className="text-emerald-200 font-bold mt-0.5">
                    {savedContract.cropOrItem} — {savedContract.quantityText}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#042316] border border-white/10">
                  <div className="text-white/55 text-[10px] font-bold">
                    {isAr ? `السعر / عمولة ${savedContract.commissionPct}%` : `Price / ${savedContract.commissionPct}% Fee`}
                  </div>
                  <div className="text-white font-bold mt-0.5">
                    {savedContract.priceText}
                    {savedContract.commissionAmountText ? (
                      <span className="text-amber-300 font-mono-tabular"> · {savedContract.commissionAmountText}</span>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Agreement Text */}
              <div className="p-3.5 rounded-xl bg-white/5 border border-white/15 space-y-2">
                <div className="text-[11px] font-extrabold text-amber-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{isAr ? 'نص الاتفاقية الموثّقة' : 'Documented Agreement Text'}</span>
                </div>
                <p className="text-xs leading-relaxed text-white/90 whitespace-pre-line">
                  {savedContract.agreementText}
                </p>
              </div>

              {/* Saved Signature Image */}
              {safePreviewSig && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-emerald-200">
                    {isAr ? 'صورة التوقيع الإلكتروني المحفوظة:' : 'Saved Electronic Signature:'}
                  </div>
                  <div className="rounded-xl bg-white p-3 border-2 border-emerald-400/50 flex items-center justify-center">
                    <img
                      src={safePreviewSig}
                      alt={isAr ? 'التوقيع الإلكتروني المعتمد' : 'Approved Signature'}
                      className="max-h-36 object-contain"
                    />
                  </div>
                </div>
              )}

              {/* Download / Print / Share Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintContract}
                    className="h-10 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{isAr ? 'طباعة / PDF' : 'Print / PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtmlContract}
                    className="h-10 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isAr ? 'تحميل ملف للطباعة' : 'Download Printable File'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareContract()}
                    className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'مشاركة العقد' : 'Share'}</span>
                  </button>
                  {waSummary && (
                    <a
                      href={waSummary}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 px-3.5 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/45 text-emerald-100 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setEditingMode(true)}
                  className="h-10 px-3.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-white/80 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحديث التوقيع' : 'Re-sign'}</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleApproveAndSave(e)} className="space-y-4">
              {/* Party & Deal Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? 'اسم الطرف المتعاقد *' : 'Party Full Name *'}
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={120}
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-amber-200 mb-1">
                    {isAr ? 'الرقم الوطني / رقم السجل *' : 'National ID / Registry # *'}
                  </label>
                  <input
                    required
                    type="text"
                    dir="ltr"
                    minLength={5}
                    maxLength={32}
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    placeholder="0101XXXXXXXX"
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-amber-400/50 text-xs text-white font-mono-tabular focus:outline-none focus:border-amber-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? 'الكمية *' : 'Quantity *'}
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={80}
                    value={quantityText}
                    onChange={(e) => setQuantityText(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? 'السعر المتفق عليه *' : 'Agreed Price *'}
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={120}
                    value={priceText}
                    onChange={(e) => setPriceText(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? 'المحصول / البضاعة *' : 'Crop / Item *'}
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={160}
                    value={cropOrItem}
                    onChange={(e) => setCropOrItem(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? `قيمة العمولة ${commissionPct}% التقديرية (اختياري)` : `Estimated ${commissionPct}% Fee (optional)`}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={commissionAmountText}
                    onChange={(e) => setCommissionAmountText(e.target.value)}
                    placeholder={isAr ? 'مثال: $100 / 14,500 ل.س' : 'e.g. $100'}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              {/* Short Brokerage Agreement Preview */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-1.5">
                <div className="text-[11px] font-extrabold text-amber-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? `نص اتفاقية الوساطة المختصرة (عمولة ELSO ${commissionPct}% عند التحميل)`
                      : `Short Brokerage Agreement (ELSO ${commissionPct}% Fee on Loading)`}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-white/90 whitespace-pre-line">
                  {liveAgreementText}
                </p>
              </div>

              {/* HTML5 Touch Signature Pad */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <PenTool className="w-3.5 h-3.5 text-emerald-300" />
                    <span>
                      {isAr
                        ? 'مربع التوقيع الإلكتروني باللمس (وقّع بإصبعك أو القلم داخل المربع)'
                        : 'Touch Signature Pad (sign with finger or pointer)'}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={handleClearCanvas}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>{isAr ? 'مسح' : 'Clear'}</span>
                  </button>
                </div>

                <div className="rounded-xl overflow-hidden border-2 border-emerald-400/60 bg-white shadow-inner">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    className="w-full h-[160px] block touch-none select-none cursor-crosshair"
                  />
                </div>
                <p className="text-[10px] text-white/60">
                  {hasStroke
                    ? isAr
                      ? '✓ تم التقاط التوقيع — اضغط «اعتماد وتوثيق العقد» لحفظه مع بيانات الصفقة والتاريخ.'
                      : '✓ Signature captured — click Approve & Document Contract to save.'
                    : isAr
                      ? 'ارسم توقيعك داخل الإطار الأبيض أعلاه (يدعم اللمس على الهاتف والجهاز اللوحي).'
                      : 'Draw your signature inside the white box above.'}
                </p>
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/35 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              {/* Form Footer Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                {savedContract && (
                  <button
                    type="button"
                    onClick={() => setEditingMode(false)}
                    className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                  >
                    {isAr ? 'إلغاء التعديل' : 'Cancel'}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSignature className="w-4 h-4" />
                  )}
                  <span>
                    {saving
                      ? isAr ? 'جاري التوثيق والحفظ...' : 'Saving...'
                      : isAr ? 'اعتماد وتوثيق العقد' : 'Approve & Document Contract'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
