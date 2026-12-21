import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Sun,
  Zap,
} from 'lucide-react';
import { GovernorateInfo, Language, SolarProviderRecord } from '../types';
import { getGovernorateById } from '../data/syriaData';
import { buildWhatsAppUrl } from '../utils/imageCompress';

interface SolarApprovedProvidersCardProps {
  lang: Language;
  selectedGov: GovernorateInfo;
  solarProviders: SolarProviderRecord[];
  calculatedKw: number;
  onSendSpecsToChat: (summarySubject: string, summaryDetails?: string, targetUid?: string) => void;
}

export const SolarApprovedProvidersCard: React.FC<SolarApprovedProvidersCardProps> = ({
  lang,
  selectedGov,
  solarProviders,
  calculatedKw,
  onSendSpecsToChat,
}) => {
  const isAr = lang === 'ar';
  const [showAllGovs, setShowAllGovs] = useState(false);

  const govProviders = useMemo(
    () =>
      solarProviders.filter(
        (p) => p.isActive && p.governorateId === selectedGov.id
      ),
    [solarProviders, selectedGov.id]
  );

  const allActiveProviders = useMemo(
    () => solarProviders.filter((p) => p.isActive),
    [solarProviders]
  );

  const displayedProviders = showAllGovs ? allActiveProviders : govProviders;

  return (
    <div className="bg-white border border-amber-500/30 rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#052E1C]/10 pb-3.5">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700 mb-0.5">
            <Sun className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isAr
                ? `دليل الشركاء المعتمدين · ${showAllGovs ? 'جميع المحافظات' : selectedGov.nameAr}`
                : `Certified Partners Directory · ${showAllGovs ? 'All Governorates' : selectedGov.nameEn}`}
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#052E1C]">
            {isAr
              ? 'الشركات والمهندسون المعتمدون للطاقة الشمسية في المحافظة'
              : 'Certified Solar Companies & Energy Engineers in the Governorate'}
          </h3>
        </div>

        {allActiveProviders.length > 0 && (
          <div className="inline-flex rounded-xl bg-[#F3EFE6] p-1 border border-[#052E1C]/10 gap-1 shrink-0 self-start">
            <button
              type="button"
              onClick={() => setShowAllGovs(false)}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                !showAllGovs
                  ? 'gloss-emerald text-white'
                  : 'text-[#052E1C]/75 hover:text-[#052E1C]'
              }`}
            >
              {isAr
                ? `${selectedGov.nameAr} (${govProviders.length})`
                : `${selectedGov.nameEn} (${govProviders.length})`}
            </button>
            <button
              type="button"
              onClick={() => setShowAllGovs(true)}
              className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                showAllGovs
                  ? 'gloss-emerald text-white'
                  : 'text-[#052E1C]/75 hover:text-[#052E1C]'
              }`}
            >
              {isAr
                ? `كل سوريا (${allActiveProviders.length})`
                : `All Syria (${allActiveProviders.length})`}
            </button>
          </div>
        )}
      </div>

      {displayedProviders.length === 0 ? (
        <div className="rounded-xl bg-[#FBF9F5] border border-[#052E1C]/10 p-5 text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <Zap className="w-5 h-5" />
          </div>
          <p className="text-xs sm:text-sm font-bold text-[#052E1C]">
            {isAr
              ? `لا توجد شركات طاقة شمسية أو مهندسو طاقة معتمدون في ${selectedGov.nameAr} حتى الآن.`
              : `No approved solar companies or energy engineers in ${selectedGov.nameEn} yet.`}
          </p>
          <p className="text-[11px] text-[#052E1C]/70 leading-relaxed max-w-lg mx-auto">
            {isAr
              ? 'يمكن لأصحاب شركات الطاقة الشمسية ومهندسي الطاقة التسجيل عبر بوابة التسجيل باختيار دور «شركة أو مهندس طاقة شمسية»، وسيظهر ملفهم وروابط التواصل المباشر هنا فور اعتمادهم من لوحة الإدارة.'
              : 'Solar companies and energy engineers can register via the onboarding gate as "Solar Energy Company or Engineer". Approved listings appear here automatically.'}
          </p>
          {!showAllGovs && allActiveProviders.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllGovs(true)}
              className="mt-1 px-4 py-1.5 rounded-lg gloss-emerald text-white text-xs font-bold cursor-pointer"
            >
              {isAr
                ? `عرض المعتمدين في المحافظات الأخرى (${allActiveProviders.length})`
                : `View Providers in Other Governorates (${allActiveProviders.length})`}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {displayedProviders.map((provider) => {
            const gov = getGovernorateById(provider.governorateId);
            const waText = isAr
              ? `مرحباً ${provider.displayName}، أرغب بالاستفسار عن تنفيذ منظومة طاقة شمسية في ${gov.nameAr} باستطاعة تقديرية (${calculatedKw} kWp) عبر حاسبة ELSO في المنصة الزراعية المناخية السورية.`
              : `Hello ${provider.displayName}, I'm inquiring about a solar system in ${gov.nameEn} (~${calculatedKw} kWp) via the ELSO Calculator.`;
            const waUrl = provider.phone
              ? buildWhatsAppUrl(provider.phone, waText)
              : null;
            const telDigits = provider.phone.replace(/[^\d+]/g, '');

            return (
              <div
                key={provider.id}
                className="rounded-xl bg-[#FBF9F5] border border-[#052E1C]/12 hover:border-amber-500/50 transition-colors p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300/70">
                          <BadgeCheck className="w-3 h-3 shrink-0" />
                          <span>
                            {isAr ? 'معتمد ELSO' : 'ELSO Certified'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#052E1C]/70">
                          <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                          <span>{isAr ? gov.nameAr : gov.nameEn}</span>
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#052E1C] truncate">
                        {provider.displayName}
                      </h4>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 border border-amber-300/60 flex items-center justify-center shrink-0">
                      <Sun className="w-4 h-4" />
                    </div>
                  </div>

                  <p className="text-xs font-semibold text-emerald-900">
                    {provider.specialty}
                  </p>
                  <p className="text-[11px] text-[#052E1C]/70 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#052E1C]/45 shrink-0" />
                    <span className="truncate">{provider.localityAddress}</span>
                  </p>
                  <p
                    dir="ltr"
                    className="text-[11px] font-mono-tabular font-bold text-[#052E1C]/80 text-start"
                  >
                    {provider.phone}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#052E1C]/10">
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[115px] px-3 py-2 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'واتساب مباشر' : 'WhatsApp'}</span>
                    </a>
                  )}
                  {telDigits && (
                    <a
                      href={`tel:${telDigits}`}
                      className="px-3 py-2 rounded-lg bg-[#052E1C] hover:bg-[#08452a] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'اتصال' : 'Call'}</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onSendSpecsToChat(
                        isAr
                          ? `التواصل مع شريك الطاقة المعتمد (${provider.displayName} - ${gov.nameAr}) · ${calculatedKw} kWp`
                          : `Contact Certified Solar Partner (${provider.displayName} - ${gov.nameEn}) · ${calculatedKw} kWp`,
                        isAr
                          ? `طلب مراجعة منظومة طاقة شمسية لدى ${provider.displayName} (${gov.nameAr})\nالاستطاعة المحسوبة عبر حاسبة ELSO: ${calculatedKw} kWp\nالتخصص: ${provider.specialty}`.slice(
                              0,
                              400
                            )
                          : `Solar system review request for ${provider.displayName} (${gov.nameEn})\nCalculated ELSO PV size: ${calculatedKw} kWp\nSpecialty: ${provider.specialty}`.slice(
                              0,
                              400
                            ),
                        provider.ownerUid
                      )
                    }
                    className="px-3 py-2 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-700/25 text-emerald-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'مراسلة' : 'Message'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
