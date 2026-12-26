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
  BrokeragePartyRole,
  Language,
} from '../types';
import { OperationType, auth, db, handleFirestoreError, sanitizeText } from '../firebase';
import { buildWhatsAppUrl } from '../utils/imageCompress';
import { getDamascusDateStamp } from '../utils/csvExport';
import { getTieredCommissionPct } from '../utils/orderPricing';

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
const DEFAULT_FIRST_PARTY = 'منصة ELSO للتوريد والوساطة الزراعية';

const PARTY_ROLE_LABELS: Record<BrokeragePartyRole, { ar: string; en: string }> = {
  sorting_center: { ar: 'مركز فرز', en: 'Sorting Center' },
  merchant: { ar: 'تاجر', en: 'Merchant' },
};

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

function parseTonsFromText(text?: string): number {
  if (!text) return 0;
  const cleaned = String(text).replace(/,/g, '');
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (text.includes('كغ') || /\bkg\b/i.test(text)) {
    return Number((num / 1000).toFixed(3));
  }
  return num;
}

function buildAgreementText(params: {
  firstPartyName: string;
  partyName: string;
  partyRole: BrokeragePartyRole;
  nationalId: string;
  cropOrItem: string;
  quantityText: string;
  priceText: string;
  commissionPct: number;
  commissionAmountText: string;
  signedDate: string;
}): string {
  const firstParty = params.firstPartyName.trim() || DEFAULT_FIRST_PARTY;
  const name = params.partyName.trim() || '....................';
  const roleAr = PARTY_ROLE_LABELS[params.partyRole]?.ar || 'تاجر';
  const nid = params.nationalId.trim() || '....................';
  const item = params.cropOrItem.trim() || '....................';
  const qty = params.quantityText.trim() || '....................';
  const price = params.priceText.trim() || '....................';
  const pct =
    Number.isFinite(params.commissionPct) && params.commissionPct > 0
      ? params.commissionPct
      : 5;
  const commExtra = params.commissionAmountText.trim()
    ? ` (${params.commissionAmountText.trim()})`
    : '';

  return [
    `عقد وساطة تجارية ثنائي — ${firstParty}`,
    `بتاريخ ${params.signedDate}، تم الاتفاق والتراضي بين الطرف الأول: (${firstParty})، والطرف الثاني: السيد/السادة (${name})، بصفته: (${roleAr})، حامل الرقم الوطني/السجل رقم: (${nid})، وبكامل الأهلية القانونية، على تنفيذ صفقة وساطة وتوريد للمحصول/البضاعة: ${item}، وبكمية: ${qty}، وبسعر متفق عليه: ${price}.`,
    `يقرّ الطرف الثاني صراحةً باستحقاق الطرف الأول لعمولة وساطة وتنسيق تجاري قدرها ${pct}% من قيمة البضاعة${commExtra} (وفق شرائح الحجم المعتمدة: أقل من 20 طن 5%، من 20 إلى 100 طن 3%، أكثر من 100 طن 2%)، وتُدفع نقداً أو بتحويل معتمد عند التحميل مباشرةً، ويُعدّ التوقيع أدناه مع بصمة الإبهام بالحبر على النسخة المطبوعة إقراراً ملزماً ببنود هذا العقد.`,
  ].join('\n\n');
}

function buildPrintableContractHtml(contract: {
  contractRef: string;
  firstPartyName?: string;
  partyName: string;
  partyRole?: BrokeragePartyRole;
  nationalId: string;
  partyPhone: string;
  cropOrItem: string;
  quantityTons?: number;
  quantityText: string;
  priceText: string;
  commissionPct: number;
  commissionAmountText: string;
  witnessOneName?: string;
  witnessTwoName?: string;
  agreementText: string;
  signatureDataUrl: string;
  signedDate: string;
  signedAtIso: string;
}): string {
  const safeSig = SAFE_SIGNATURE_DATA_URL_RE.test(contract.signatureDataUrl)
    ? contract.signatureDataUrl
    : '';
  const firstParty = contract.firstPartyName?.trim() || DEFAULT_FIRST_PARTY;
  const roleLabel =
    PARTY_ROLE_LABELS[contract.partyRole || 'merchant']?.ar || 'تاجر';
  const witness1 = contract.witnessOneName?.trim() || '';
  const witness2 = contract.witnessTwoName?.trim() || '';
  const paragraphs = contract.agreementText
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(contract.contractRef)} — عقد وساطة تجارية ثنائي</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Tajawal", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 18px;
      line-height: 1.65;
    }
    .sheet {
      max-width: 790px;
      margin: 0 auto;
      border: 2px solid #064e3b;
      border-radius: 12px;
      padding: 24px 28px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      border-bottom: 2px solid #064e3b;
      padding-bottom: 12px;
      margin-bottom: 16px;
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
      font-size: 11.5px;
      color: #0f172a;
      direction: ltr;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      line-height: 1.5;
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
      margin-bottom: 16px;
      font-size: 12.5px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 11px;
      text-align: right;
    }
    th {
      background: #f0fdf4;
      color: #064e3b;
      width: 24%;
      font-weight: 700;
    }
    .agreement {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-right: 4px solid #064e3b;
      border-radius: 8px;
      padding: 12px 16px;
      font-size: 12.8px;
      margin-bottom: 18px;
    }
    .agreement p { margin: 0 0 8px 0; }
    .agreement p:last-child { margin-bottom: 0; }
    .sig-grid {
      display: grid;
      grid-template-columns: 1fr 1.35fr;
      gap: 14px;
      margin-top: 12px;
    }
    .sig-box {
      border: 1.5px solid #334155;
      border-radius: 10px;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 158px;
    }
    .sig-title {
      font-size: 12px;
      font-weight: 800;
      color: #064e3b;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 5px;
      margin-bottom: 8px;
      text-align: center;
    }
    .party-two-body {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex: 1;
    }
    .sig-canvas-area {
      flex: 1;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .sig-img {
      max-width: 100%;
      max-height: 82px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .thumb-box {
      width: 92px;
      height: 106px;
      border: 2px solid #0f172a;
      border-radius: 8px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      padding: 5px 4px;
      background: #fafafa;
      text-align: center;
    }
    .thumb-label {
      font-size: 10px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
      border-top: 1px dashed #94a3b8;
      width: 100%;
      padding-top: 3px;
    }
    .sig-blank {
      height: 76px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      color: #94a3b8;
      font-size: 11px;
    }
    .sig-foot {
      font-size: 10.5px;
      color: #475569;
      border-top: 1px solid #cbd5e1;
      padding-top: 5px;
      margin-top: 8px;
      text-align: center;
    }
    .witness-section {
      margin-top: 14px;
      border: 1.5px solid #475569;
      border-radius: 10px;
      padding: 11px 14px;
    }
    .witness-heading {
      font-size: 12px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 10px;
      text-align: center;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .witness-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px;
    }
    .witness-card {
      font-size: 11.5px;
      line-height: 2;
      color: #1e293b;
    }
    .witness-line {
      border-bottom: 1px dotted #64748b;
      display: inline-block;
      min-width: 135px;
      padding: 0 4px;
    }
    .footer-note {
      margin-top: 12px;
      font-size: 10px;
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
        <div class="badge">عقد وساطة تجارية ثنائي رسمي</div>
        <h1 class="brand">${escapeHtml(firstParty)}</h1>
        <div class="sub">اتفاقية وساطة وتنسيق تجاري وإقرار عمولة الشرائح المعتمدة (عند التحميل)</div>
      </div>
      <div class="meta">
        <div><strong>Ref:</strong> ${escapeHtml(contract.contractRef)}</div>
        <div><strong>Date:</strong> ${escapeHtml(contract.signedDate)}</div>
        <div><strong>Commission:</strong> ${escapeHtml(String(contract.commissionPct))}%</div>
      </div>
    </div>

    <table>
      <tr>
        <th>الطرف الأول</th>
        <td colspan="3"><strong>${escapeHtml(firstParty)}</strong></td>
      </tr>
      <tr>
        <th>اسم الطرف الثاني</th>
        <td><strong>${escapeHtml(contract.partyName)}</strong></td>
        <th>صفة الطرف الثاني</th>
        <td><strong>${escapeHtml(roleLabel)}</strong></td>
      </tr>
      <tr>
        <th>الرقم الوطني / السجل</th>
        <td dir="ltr" style="text-align:right;font-family:monospace;">${escapeHtml(contract.nationalId)}</td>
        <th>رقم الهاتف</th>
        <td dir="ltr" style="text-align:right;font-family:monospace;">${escapeHtml(contract.partyPhone || '—')}</td>
      </tr>
      <tr>
        <th>المحصول / البضاعة</th>
        <td>${escapeHtml(contract.cropOrItem)}</td>
        <th>الكمية</th>
        <td>${escapeHtml(contract.quantityText)}${typeof contract.quantityTons === 'number' && contract.quantityTons > 0 ? ` (${escapeHtml(String(contract.quantityTons))} طن)` : ''}</td>
      </tr>
      <tr>
        <th>السعر المتفق عليه</th>
        <td>${escapeHtml(contract.priceText)}</td>
        <th>عمولة الوساطة</th>
        <td><strong>${escapeHtml(String(contract.commissionPct))}% تُدفع عند التحميل</strong>${contract.commissionAmountText ? ` — ${escapeHtml(contract.commissionAmountText)}` : ''}</td>
      </tr>
    </table>

    <div class="agreement">${paragraphs}</div>

    <div class="sig-grid">
      <div class="sig-box">
        <div class="sig-title">توقيع الطرف الأول (منصة ELSO)</div>
        <div class="sig-blank">التوقيع والختم الرسمي</div>
        <div class="sig-foot">${escapeHtml(firstParty)}<br />التاريخ: ${escapeHtml(contract.signedDate)}</div>
      </div>

      <div class="sig-box">
        <div class="sig-title">توقيع الطرف الثاني (${escapeHtml(roleLabel)}) وبصمة الإبهام</div>
        <div class="party-two-body">
          <div class="sig-canvas-area">
            ${safeSig ? `<img class="sig-img" src="${safeSig}" alt="توقيع الطرف الثاني الإلكتروني" />` : '<div class="sig-blank">التوقيع</div>'}
          </div>
          <div class="thumb-box">
            <span class="thumb-label">بصمة الإبهام<br />بالحبر</span>
          </div>
        </div>
        <div class="sig-foot">${escapeHtml(contract.partyName)} · الرقم الوطني: ${escapeHtml(contract.nationalId)}</div>
      </div>
    </div>

    <div class="witness-section">
      <div class="witness-heading">خانات توقيع الشهود</div>
      <div class="witness-grid">
        <div class="witness-card">
          <div><strong>الشاهد الأول:</strong> <span class="witness-line">${witness1 ? escapeHtml(witness1) : '&nbsp;'}</span></div>
          <div><strong>الرقم الوطني:</strong> <span class="witness-line">&nbsp;</span></div>
          <div><strong>التوقيع:</strong> <span class="witness-line">&nbsp;</span></div>
        </div>
        <div class="witness-card">
          <div><strong>الشاهد الثاني:</strong> <span class="witness-line">${witness2 ? escapeHtml(witness2) : '&nbsp;'}</span></div>
          <div><strong>الرقم الوطني:</strong> <span class="witness-line">&nbsp;</span></div>
          <div><strong>التوقيع:</strong> <span class="witness-line">&nbsp;</span></div>
        </div>
      </div>
    </div>

    <div class="footer-note">
      تم حفظ التوقيع الإلكتروني وبيانات العقد رقمياً في قاعدة بيانات منصة ELSO بتاريخ ${escapeHtml(contract.signedAtIso.replace('T', ' ').slice(0, 19))} · المرجع: ${escapeHtml(contract.contractRef)}.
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

  const [firstPartyName, setFirstPartyName] = useState(DEFAULT_FIRST_PARTY);
  const [partyName, setPartyName] = useState('');
  const [partyRole, setPartyRole] = useState<BrokeragePartyRole>('merchant');
  const [nationalId, setNationalId] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [cropOrItem, setCropOrItem] = useState('');
  const [quantityTonsInput, setQuantityTonsInput] = useState('');
  const [quantityText, setQuantityText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [manualPctDraft, setManualPctDraft] = useState('');
  const [commissionAmountText, setCommissionAmountText] = useState('');
  const [witnessOneName, setWitnessOneName] = useState('');
  const [witnessTwoName, setWitnessTwoName] = useState('');
  const [hasStroke, setHasStroke] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const todayStamp = useMemo(() => getDamascusDateStamp(), [isOpen]);

  const parsedTons = useMemo(() => {
    const n = Number(quantityTonsInput);
    if (Number.isFinite(n) && n >= 0) return n;
    return parseTonsFromText(quantityText);
  }, [quantityTonsInput, quantityText]);

  const autoTierPct = useMemo(() => getTieredCommissionPct(parsedTons), [parsedTons]);

  const effectiveCommissionPct = useMemo(() => {
    const trimmed = manualPctDraft.trim();
    if (trimmed !== '') {
      const n = Number(trimmed);
      if (Number.isFinite(n) && n >= 0.1 && n <= 100) {
        return Math.round(n * 100) / 100;
      }
    }
    return autoTierPct;
  }, [manualPctDraft, autoTierPct]);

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
    const initialTons =
      typeof target.quantityTons === 'number' && target.quantityTons > 0
        ? target.quantityTons
        : parseTonsFromText(target.quantityText);
    const inferredAutoPct = getTieredCommissionPct(initialTons);

    setErrorMsg('');
    setSavedContract(null);
    setFirstPartyName(target.firstPartyName || DEFAULT_FIRST_PARTY);
    setPartyName(target.partyName || '');
    setPartyRole(target.partyRole || 'merchant');
    setNationalId('');
    setPartyPhone(target.partyPhone || '');
    setCropOrItem(target.cropOrItem || '');
    setQuantityTonsInput(initialTons > 0 ? String(initialTons) : '');
    setQuantityText(target.quantityText || (initialTons > 0 ? `${initialTons} طن` : ''));
    setPriceText(target.priceText || '');
    setCommissionAmountText(target.commissionAmountText || '');
    setWitnessOneName('');
    setWitnessTwoName('');
    setManualPctDraft(
      typeof target.commissionPct === 'number' &&
        target.commissionPct >= 0.1 &&
        target.commissionPct <= 100 &&
        target.commissionPct !== inferredAutoPct
        ? String(target.commissionPct)
        : ''
    );
    setEditingMode(true);

    if (target.sourceType === 'standalone') {
      setLoadingExisting(false);
      return;
    }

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
          setFirstPartyName(record.firstPartyName || DEFAULT_FIRST_PARTY);
          setPartyName(record.partyName);
          setPartyRole(record.partyRole || 'merchant');
          setNationalId(record.nationalId);
          setPartyPhone(record.partyPhone);
          setCropOrItem(record.cropOrItem);
          setQuantityTonsInput(
            typeof record.quantityTons === 'number' && record.quantityTons > 0
              ? String(record.quantityTons)
              : String(parseTonsFromText(record.quantityText) || '')
          );
          setQuantityText(record.quantityText);
          setPriceText(record.priceText);
          setManualPctDraft(String(record.commissionPct));
          setCommissionAmountText(record.commissionAmountText);
          setWitnessOneName(record.witnessOneName || '');
          setWitnessTwoName(record.witnessTwoName || '');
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
        firstPartyName,
        partyName,
        partyRole,
        nationalId,
        cropOrItem,
        quantityText,
        priceText,
        commissionPct: effectiveCommissionPct,
        commissionAmountText,
        signedDate: savedContract && !editingMode ? savedContract.signedDate : todayStamp,
      }),
    [
      firstPartyName,
      partyName,
      partyRole,
      nationalId,
      cropOrItem,
      quantityText,
      priceText,
      effectiveCommissionPct,
      commissionAmountText,
      savedContract,
      editingMode,
      todayStamp,
    ]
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

  const printHtmlViaIframe = (html: string) => {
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

  const handleApproveAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setErrorMsg('');

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setErrorMsg(isAr ? 'يرجى تسجيل الدخول بحساب المشرفة العليا أولاً.' : 'Please sign in as Super Admin.');
      return;
    }

    const cleanFirstParty = sanitizeText(firstPartyName || DEFAULT_FIRST_PARTY, 120);
    const cleanParty = sanitizeText(partyName, 120);
    const cleanNationalId = sanitizeText(nationalId, 32);
    const cleanPhone = sanitizeText(partyPhone, 32);
    const cleanCrop = sanitizeText(cropOrItem, 160);
    const safeTons =
      Number.isFinite(parsedTons) && parsedTons >= 0 && parsedTons <= 1000000
        ? Number(parsedTons.toFixed(3))
        : 0;
    const cleanQty = sanitizeText(
      quantityText.trim() || (safeTons > 0 ? `${safeTons} طن` : ''),
      80
    );
    const cleanPrice = sanitizeText(priceText, 120);
    const cleanCommAmt = sanitizeText(commissionAmountText, 120);
    const cleanW1 = sanitizeText(witnessOneName, 120);
    const cleanW2 = sanitizeText(witnessTwoName, 120);

    if (cleanParty.length < 2) {
      setErrorMsg(isAr ? 'يرجى إدخال اسم الطرف الثاني.' : 'Enter second party name.');
      return;
    }
    if (cleanNationalId.length < 5) {
      setErrorMsg(
        isAr
          ? 'يرجى إدخال الرقم الوطني للطرف الثاني (5 خانات على الأقل).'
          : 'Enter a valid national ID (min 5 characters).'
      );
      return;
    }
    if (cleanCrop.length < 1) {
      setErrorMsg(isAr ? 'يرجى إدخال نوع المحصول / البضاعة.' : 'Enter crop or item.');
      return;
    }
    if (cleanQty.length < 1) {
      setErrorMsg(isAr ? 'يرجى إدخال الكمية المطلوبة (بالطن).' : 'Enter quantity.');
      return;
    }
    if (cleanPrice.length < 1) {
      setErrorMsg(isAr ? 'يرجى إدخال السعر المتفق عليه.' : 'Enter agreed price.');
      return;
    }
    if (!hasStroke || !canvasRef.current) {
      setErrorMsg(
        isAr
          ? 'يرجى توقيع الطرف الثاني بإصبعه أو بالماوس داخل مربع التوقيع قبل الاعتماد.'
          : 'Second party must sign inside the signature pad before saving.'
      );
      return;
    }

    const signatureDataUrl = exportCompactSignature(canvasRef.current);
    if (
      !signatureDataUrl ||
      !SAFE_SIGNATURE_DATA_URL_RE.test(signatureDataUrl) ||
      signatureDataUrl.length > MAX_SIGNATURE_LEN
    ) {
      setErrorMsg(
        isAr
          ? 'تعذّر معالجة صورة التوقيع. يرجى مسح المربع وإعادة التوقيع.'
          : 'Could not process signature image. Clear and try again.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const signedDate = getDamascusDateStamp();
    const agreementText = sanitizeText(
      buildAgreementText({
        firstPartyName: cleanFirstParty,
        partyName: cleanParty,
        partyRole,
        nationalId: cleanNationalId,
        cropOrItem: cleanCrop,
        quantityText: cleanQty,
        priceText: cleanPrice,
        commissionPct: effectiveCommissionPct,
        commissionAmountText: cleanCommAmt,
        signedDate,
      }),
      2000
    );

    setSaving(true);
    try {
      if (savedContract) {
        const updatedFields = {
          firstPartyName: cleanFirstParty,
          partyName: cleanParty,
          partyRole,
          nationalId: cleanNationalId,
          partyPhone: cleanPhone,
          cropOrItem: cleanCrop,
          quantityTons: safeTons,
          quantityText: cleanQty,
          priceText: cleanPrice,
          commissionPct: effectiveCommissionPct,
          commissionAmountText: cleanCommAmt,
          witnessOneName: cleanW1,
          witnessTwoName: cleanW2,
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
            ? `تم تحديث وتوثيق عقد الوساطة الثنائي (${nextRecord.contractRef}) مع التوقيع الإلكتروني.`
            : `Updated and saved signed contract (${nextRecord.contractRef}).`
        );
      } else {
        const contractRef = generateContractRef();
        const safeSourceId =
          target.sourceType === 'standalone'
            ? contractRef
            : sanitizeText(target.sourceId, 128);
        const payload = {
          contractRef,
          sourceType: target.sourceType,
          sourceId: safeSourceId,
          firstPartyName: cleanFirstParty,
          partyName: cleanParty,
          partyRole,
          nationalId: cleanNationalId,
          partyPhone: cleanPhone,
          cropOrItem: cleanCrop,
          quantityTons: safeTons,
          quantityText: cleanQty,
          priceText: cleanPrice,
          commissionPct: effectiveCommissionPct,
          commissionAmountText: cleanCommAmt,
          witnessOneName: cleanW1,
          witnessTwoName: cleanW2,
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
            ? `تم اعتماد وتوثيق عقد الوساطة الثنائي (${contractRef}) وحفظ توقيع الطرف الثاني بنجاح.`
            : `Approved and saved bilateral contract (${contractRef}).`
        );
      }
    } catch (err) {
      handleFirestoreError(
        err,
        savedContract ? OperationType.UPDATE : OperationType.CREATE,
        'brokerageContracts'
      );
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
    if (savedContract && !editingMode) {
      printHtmlViaIframe(buildPrintableContractHtml(savedContract));
      return;
    }
    const sigPreview =
      hasStroke && canvasRef.current ? exportCompactSignature(canvasRef.current) : '';
    printHtmlViaIframe(
      buildPrintableContractHtml({
        contractRef: savedContract?.contractRef || generateContractRef(),
        firstPartyName: firstPartyName || DEFAULT_FIRST_PARTY,
        partyName: partyName || '—',
        partyRole,
        nationalId: nationalId || '—',
        partyPhone,
        cropOrItem: cropOrItem || '—',
        quantityTons: parsedTons > 0 ? parsedTons : undefined,
        quantityText: quantityText || (parsedTons > 0 ? `${parsedTons} طن` : '—'),
        priceText: priceText || '—',
        commissionPct: effectiveCommissionPct,
        commissionAmountText,
        witnessOneName,
        witnessTwoName,
        agreementText: liveAgreementText,
        signatureDataUrl: sigPreview,
        signedDate: todayStamp,
        signedAtIso: new Date().toISOString(),
      })
    );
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
    const roleAr = PARTY_ROLE_LABELS[savedContract.partyRole || 'merchant'].ar;
    const summaryText = [
      `عقد وساطة تجارية ثنائي موثّق — منصة ELSO`,
      `المرجع: ${savedContract.contractRef}`,
      `الطرف الثاني: ${savedContract.partyName} (${roleAr})`,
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
          `توثيق عقد وساطة تجارية ثنائي — منصة ELSO ✅`,
          `رقم العقد: ${savedContract.contractRef}`,
          `الطرف الثاني: ${savedContract.partyName} (${PARTY_ROLE_LABELS[savedContract.partyRole || 'merchant'].ar})`,
          `الرقم الوطني: ${savedContract.nationalId}`,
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

  const savedRoleLabel =
    savedContract && savedContract.partyRole
      ? isAr
        ? PARTY_ROLE_LABELS[savedContract.partyRole].ar
        : PARTY_ROLE_LABELS[savedContract.partyRole].en
      : isAr
        ? 'تاجر'
        : 'Merchant';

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
                  ? 'نموذج عقد وساطة تجارية ثنائي (ELSO)'
                  : 'Bilateral Commercial Brokerage Agreement (ELSO)'}
              </span>
            </h3>
            <p className="text-[11px] text-emerald-200/75 mt-0.5 truncate">
              {target.referenceLabel
                ? `${isAr ? 'المرجع المرتبط:' : 'Linked Ref:'} ${target.referenceLabel}`
                : isAr
                  ? 'عمولة متدرجة تلقائياً حسب الشرائح (<20 طن: 5% · 20–100 طن: 3% · >100 طن: 2%)'
                  : 'Auto-tiered commission (<20t: 5% · 20–100t: 3% · >100t: 2%)'}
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
                      {isAr ? 'تم اعتماد وتوثيق العقد الثنائي بنجاح' : 'Bilateral Contract Approved & Saved'}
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
                  <div className="text-white/55 text-[10px] font-bold">
                    {isAr ? 'الطرف الثاني / الصفة' : 'Second Party / Role'}
                  </div>
                  <div className="text-white font-extrabold mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{savedContract.partyName}</span>
                    <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                      {savedRoleLabel}
                    </span>
                  </div>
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

              {/* Saved Signature Preview + Ink Thumbprint Notice */}
              {safePreviewSig && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-emerald-200">
                    {isAr
                      ? 'صورة توقيع الطرف الثاني المحفوظة (يظهر مربع بصمة الإبهام وخانات الشهود عند الطباعة):'
                      : 'Saved Second-Party Signature (ink thumbprint box & witness lines appear on print):'}
                  </div>
                  <div className="rounded-xl bg-white p-3 border-2 border-emerald-400/50 flex items-center justify-center">
                    <img
                      src={safePreviewSig}
                      alt={isAr ? 'توقيع الطرف الثاني المعتمد' : 'Approved Second-Party Signature'}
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
                    <span>{isAr ? 'طباعة العقد الرسمي' : 'Print Official Contract'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadHtmlContract}
                    className="h-10 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#052E1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{isAr ? 'تحميل للطباعة' : 'Download Printable'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareContract()}
                    className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'مشاركة' : 'Share'}</span>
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
              {/* First Party */}
              <div>
                <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                  {isAr ? 'الطرف الأول (الوسيط / المنصة)' : 'First Party (Platform)'}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={firstPartyName}
                  onChange={(e) => setFirstPartyName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Second Party Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? 'اسم الطرف الثاني *' : 'Second Party Name *'}
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={120}
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder={isAr ? 'الاسم الكامل أو اسم المركز / الشركة' : 'Full name or business name'}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-amber-200 mb-1">
                    {isAr ? 'صفة الطرف الثاني *' : 'Second Party Role *'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 h-9">
                    {(['sorting_center', 'merchant'] as BrokeragePartyRole[]).map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setPartyRole(role)}
                        className={`rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                          partyRole === role
                            ? 'bg-amber-400 text-[#052E1C] border-amber-300'
                            : 'bg-[#042316] text-white/80 border-white/20 hover:bg-white/10'
                        }`}
                      >
                        {isAr ? PARTY_ROLE_LABELS[role].ar : PARTY_ROLE_LABELS[role].en}
                      </button>
                    ))}
                  </div>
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
                    {isAr ? 'رقم الهاتف (اختياري)' : 'Phone (optional)'}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    maxLength={32}
                    value={partyPhone}
                    onChange={(e) => setPartyPhone(e.target.value)}
                    placeholder="+963 9XX XXX XXX"
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white font-mono-tabular focus:outline-none focus:border-emerald-400"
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
                    placeholder={isAr ? 'مثال: برتقال أبو صرة نخب أول' : 'e.g. Abu Surra Orange'}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-200 mb-1">
                    {isAr ? 'الكمية بالطن (تحسب العمولة تلقائياً) *' : 'Quantity in Tons (auto-tiers fee) *'}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      step="any"
                      dir="ltr"
                      value={quantityTonsInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuantityTonsInput(val);
                        const num = Number(val);
                        if (Number.isFinite(num) && num > 0) {
                          setQuantityText(`${num} طن`);
                        }
                      }}
                      placeholder="25"
                      className="w-24 h-9 px-2.5 rounded-lg bg-[#042316] border border-emerald-400/50 text-xs font-mono-tabular font-bold text-emerald-200 focus:outline-none focus:border-emerald-300"
                    />
                    <input
                      required
                      type="text"
                      maxLength={80}
                      value={quantityText}
                      onChange={(e) => setQuantityText(e.target.value)}
                      placeholder={isAr ? 'مثال: 25 طن' : 'e.g. 25 Tons'}
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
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
                    placeholder={isAr ? 'مثال: 50 ل.س/كغ' : 'e.g. $500/ton'}
                    className="w-full h-9 px-3 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="text-[11px] font-bold text-amber-200">
                      {isAr ? `نسبة العمولة التلقائية: ${autoTierPct}%` : `Auto Tier Fee: ${autoTierPct}%`}
                    </label>
                    {manualPctDraft.trim() !== '' && (
                      <button
                        type="button"
                        onClick={() => setManualPctDraft('')}
                        className="text-[10px] font-bold text-emerald-300 hover:underline cursor-pointer"
                      >
                        {isAr ? 'إعادة للتلقائي' : 'Reset Auto'}
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0.1}
                      max={100}
                      step="0.25"
                      dir="ltr"
                      value={manualPctDraft}
                      onChange={(e) => setManualPctDraft(e.target.value)}
                      placeholder={`${autoTierPct}%`}
                      className="w-20 h-9 px-2 rounded-lg bg-[#042316] border border-amber-400/50 text-xs font-mono-tabular font-bold text-amber-200 placeholder:text-amber-200/60"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      value={commissionAmountText}
                      onChange={(e) => setCommissionAmountText(e.target.value)}
                      placeholder={isAr ? 'قيمة العمولة (اختياري)' : 'Fee amount (optional)'}
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-[#042316] border border-white/20 text-xs text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>
              </div>

              {/* Tiered Commission Strip */}
              <div className="px-3 py-2 rounded-xl bg-black/25 border border-emerald-400/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-emerald-200 font-bold">
                  {isAr
                    ? `النسبة المطبّقة حالياً: ${effectiveCommissionPct}%`
                    : `Applied Rate: ${effectiveCommissionPct}%`}
                </span>
                <span className="text-white/70">
                  {isAr
                    ? 'الشرائح: أقل من 20 طن (5%) · 20–100 طن (3%) · أكثر من 100 طن (2%)'
                    : 'Tiers: <20t (5%) · 20–100t (3%) · >100t (2%)'}
                </span>
              </div>

              {/* Optional Witness Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  maxLength={120}
                  value={witnessOneName}
                  onChange={(e) => setWitnessOneName(e.target.value)}
                  placeholder={isAr ? 'اسم الشاهد الأول للطباعة (اختياري)' : 'Witness 1 name (optional)'}
                  className="w-full h-8 px-3 rounded-lg bg-[#042316] border border-white/15 text-[11px] text-white placeholder:text-white/45"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={witnessTwoName}
                  onChange={(e) => setWitnessTwoName(e.target.value)}
                  placeholder={isAr ? 'اسم الشاهد الثاني للطباعة (اختياري)' : 'Witness 2 name (optional)'}
                  className="w-full h-8 px-3 rounded-lg bg-[#042316] border border-white/15 text-[11px] text-white placeholder:text-white/45"
                />
              </div>

              {/* Bilateral Agreement Preview */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-1.5">
                <div className="text-[11px] font-extrabold text-amber-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? `نص العقد الثنائي (عمولة ${effectiveCommissionPct}% تُدفع عند التحميل)`
                      : `Bilateral Agreement Text (${effectiveCommissionPct}% Fee on Loading)`}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-white/90 whitespace-pre-line">
                  {liveAgreementText}
                </p>
              </div>

              {/* HTML5 Touch Signature Pad for Second Party */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <PenTool className="w-3.5 h-3.5 text-emerald-300" />
                    <span>
                      {isAr
                        ? 'توقيع الطرف الثاني الإلكتروني باللمس (Canvas)'
                        : 'Second-Party Touch Signature Pad (Canvas)'}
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
                      ? '✓ تم التقاط توقيع الطرف الثاني — اضغط «اعتماد وتوثيق العقد» للحفظ في قاعدة البيانات.'
                      : '✓ Second-party signature captured — click Approve & Save.'
                    : isAr
                      ? 'وقّع بإصبعك أو القلم داخل الإطار الأبيض. عند الطباعة الرسمية يُضاف تلقائياً مربع بصمة الإبهام بالحبر وخانات الشهود.'
                      : 'Draw signature above. Official print automatically includes ink thumbprint box & witness lines.'}
                </p>
              </div>

              {errorMsg && (
                <p className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/35 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              {/* Form Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={handlePrintContract}
                  className="h-10 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/50 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isAr ? 'طباعة العقد الرسمي' : 'Print Official Contract'}</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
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
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
