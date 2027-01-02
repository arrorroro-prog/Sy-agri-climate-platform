export type Language = 'ar' | 'en';
export type StaffTeamRole = 'data_entry' | 'agronomy_lead' | 'marketing';
export type PlatformRole =
  | 'farmer'
  | 'engineer'
  | 'data_entry'
  | 'agronomy_lead'
  | 'marketing'
  | 'admin';
export type MainTabId =
  | 'overview'
  | 'climate'
  | 'agronomy'
  | 'solar'
  | 'exchange'
  | 'market'
  | 'studies'
  | 'data_admin';

export type CropType = 'citrus' | 'olives' | 'wheat' | 'cotton' | 'vegetables';
export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter' | 'all';
export type IrrigationSystem = 'drip' | 'sprinkler' | 'surface' | 'solar_pump' | 'advisory';
export type EntityType =
  | 'farmer'
  | 'farmland'
  | 'engineer'
  | 'pharmacy'
  | 'merchant'
  | 'solar_provider'
  | 'factory'
  | 'transport'
  | 'sorting_center';
export type CoverageScope = 'local' | 'governorate' | 'national';
export type RegistrationStatus = 'pending' | 'registered' | 'verified' | 'approved' | 'rejected';

export interface LocalConsultationRequest {
  id: string;
  governorateId: string;
  visitorName: string;
  visitorPhone: string;
  topic: 'agronomy' | 'market' | 'support';
  subject: string;
  details: string;
  status: 'open' | 'resolved';
  createdAtIso: string;
}

export interface GovernorateInfo {
  id: string;
  nameAr: string;
  nameEn: string;
  regionAr: string;
  regionEn: string;
  lat: number;
  lng: number;
  svgPath: string;
  labelX: number;
  labelY: number;
  crops: CropType[];
  seasonalPeak: Record<SeasonType, CropType[]>;
  baseSolarKwh: number;
  baseRainMm: number;
  baseHumidity: number;
  soilNoteAr: string;
  soilNoteEn: string;
}

export interface DailyClimatePoint {
  date: string;
  dayLabelAr: string;
  dayLabelEn: string;
  solarKwh: number; // kWh/m2
  solarMj: number; // MJ/m2 (shortwave_radiation_sum)
  rainMm: number; // mm
  et0Mm: number; // mm/day (et0_fao_evapotranspiration)
  tempMax: number;
  tempMin: number;
  humidity: number; // %
  windKmh: number;
}

export interface HistoricalClimateDay {
  date: string;
  tempMax: number;
  tempMin: number;
  precipitationSum: number;
  shortwaveRadiationSum: number; // MJ/m2
  et0Mm: number; // mm/day (et0_fao_evapotranspiration)
}

export interface PredictiveRecommendation {
  solarWindowAr: string;
  solarWindowEn: string;
  solarEfficiencyPct: number;
  irrigationActionAr: string;
  irrigationActionEn: string;
  irrigationDurationMins: number;
  waterSavingPct: number;
  humidityAlertLevel: 'normal' | 'caution' | 'high';
  humidityAdviceAr: string;
  humidityAdviceEn: string;
}

export interface RegistrationRecord {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  entityType: EntityType;
  fullName: string;
  phone: string;
  governorateId: string;
  localityAddress: string;
  cropOrSpecialty: string;
  season: SeasonType;
  areaDunams: number;
  irrigationSystem: IrrigationSystem;
  lat: number;
  lng: number;
  coverageScope?: CoverageScope;
  status: RegistrationStatus;
  enteredByUid?: string;
  enteredByName?: string;
  enteredAt?: unknown;
  partnerCode?: string;
  missionId?: string;
  estimatedTons?: number;
  verifiedAt?: unknown;
  approvedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhoneRegistryRecord {
  phoneHash: string;
  displayName: string;
  areaDunams: number;
  entityType: EntityType;
  governorateId: string;
  sourceType: 'registration' | 'join_request';
  sourceId: string;
  updatedAt?: unknown;
}

export interface ProfileUpdateRequestRecord {
  id: string;
  phoneHash: string;
  fullName: string;
  phone: string;
  governorateId: string;
  requestedRole: EntityType;
  areaDunams: number;
  localityAddress?: string;
  cropOrSpecialty?: string;
  coverageScope?: CoverageScope;
  lat?: number;
  lng?: number;
  status: 'pending' | 'applied' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MapMarkerRecord {
  id: string;
  registrationId: string;
  ownerUid: string;
  entityType: EntityType;
  displayName: string;
  governorateId: string;
  localityAddress: string;
  crop: string;
  season: SeasonType;
  irrigationSystem: string;
  areaDunams: number;
  lat: number;
  lng: number;
  coverageScope?: CoverageScope;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApprovedRoleRecord {
  uid: string;
  role: EntityType | StaffTeamRole;
  displayName: string;
  governorateId: string;
}

export interface AdvisoryRecord {
  id: string;
  authorUid: string;
  authorName: string;
  governorateId: string;
  category: 'preventive' | 'supply';
  crop: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  humidityThreshold: number;
  supplyPrice: string;
  isPublished: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MarketOfferStatus = 'available' | 'negotiating' | 'closed';

export interface MarketListingRecord {
  id: string;
  ownerUid: string;
  sellerName: string;
  listingType: 'supply_harvest' | 'factory_demand';
  crop: string;
  quantityTons: number;
  pricePerTon: string;
  governorateId: string;
  harvestWindow: string;
  notesAr: string;
  notesEn: string;
  isApproved: boolean;
  status?: 'pending' | 'approved' | 'rejected';
  offerStatus?: MarketOfferStatus;
  qualityGrade?: 'grade_1' | 'grade_2';
  pricePerKgSyp?: number;
  whatsappPhone?: string;
  imageDataUrl?: string;
  quantityLabel?: string;
  isFeatured?: boolean;
  isMerchantVerified?: boolean;
  isAdminVerifiedDeal?: boolean;
  dealCode?: string;
  dealStatus?: DealTicketStatus;
  paymentMethod?: string;
  deliveryOption?: string;
  regionName?: string;
  missionId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReferencePriceRecord {
  id: string;
  governorateId: string;
  crop: string;
  officialPriceSypKg: number;
  priceDate?: string;
  regionName?: string;
  qualityNotes?: string;
  updatedAt?: unknown;
}

export type MarketOrderStatus = 'new' | 'contacted' | 'completed';
export type MarketOrderTrack = 'self_service' | 'quick_direct' | 'admin_quick';
export type MarketPricingMode = 'fixed' | 'range' | 'market_day';
export type MarketPriceCurrency = 'USD' | 'SYP';
export type MarketPriceValidity = '24h' | '48h' | '7d';
export type MarketQualityGrade = 'grade_1' | 'grade_2' | 'processing';
export type MarketTransportChoice = 'partner' | 'self_pickup' | 'elso_assigned';
export type MarketRecurringContract = 'none' | 'weekly' | 'monthly';

export interface TransportPartnerOption {
  id: string;
  displayName: string;
  governorateId: string;
  coverageScope?: CoverageScope;
}

export interface MarketOrderRecord {
  id: string;
  listingId: string;
  sellerName: string;
  sellerPhone: string;
  crop: string;
  governorateId: string;
  destinationGovId?: string;
  shippingRouteId?: string;
  regionName: string;
  buyerName: string;
  buyerPhone: string;
  quantityValue: number;
  quantityUnit: 'kg' | 'ton' | 'box';
  quantityKg: number;
  unitPriceSypKg: number;
  estimatedTotalSyp: number;
  goodsSubtotalUsd?: number;
  goodsSubtotalSyp?: number;
  shippingCostUsd?: number;
  shippingCostSyp?: number;
  commission2PercentUsd?: number;
  commission2PercentSyp?: number;
  grandTotalUsd?: number;
  grandTotalSyp?: number;
  orderTrack?: MarketOrderTrack;
  cropVariety?: string;
  pricingMode?: MarketPricingMode;
  priceCurrency?: MarketPriceCurrency;
  targetPriceMinUsd?: number;
  targetPriceMaxUsd?: number;
  targetPriceMinSyp?: number;
  targetPriceMaxSyp?: number;
  priceValidity?: MarketPriceValidity;
  exchangeRateAtOrder?: number;
  qualityGrade?: MarketQualityGrade;
  packagingType?: string;
  pickupDateTime?: string;
  transportChoice?: MarketTransportChoice;
  transportPartnerId?: string;
  transportPartnerName?: string;
  recurringContract?: MarketRecurringContract;
  notes: string;
  status: MarketOrderStatus;
  createdAt?: unknown;
}

export interface ChatThreadRecord {
  id: string;
  creatorUid: string;
  targetOwnerUid: string;
  visitorName: string;
  visitorPhone: string;
  topic: 'agronomy' | 'market' | 'support';
  subject: string;
  lastMessage: string;
  status: 'open' | 'resolved';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessageRecord {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: 'visitor' | 'farmer' | 'pharmacy' | 'admin';
  text: string;
  createdAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  recipientUid: string;
  isBroadcast: boolean;
  severity: 'info' | 'warning' | 'alert' | 'success';
  governorateId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  createdAt?: unknown;
}

export interface DataHubConfigRecord {
  isPublic: boolean;
  tableauUrl: string;
  lookerStudioUrl: string;
  googleSheetsCsvUrl: string;
  marketPricesCsvUrl?: string;
  shippingRatesCsvUrl?: string;
  exchangeRateSyp?: number;
  adminWhatsappPhone?: string;
  colabNotebookUrl: string;
  notesAr: string;
  notesEn: string;
  updatedAt?: unknown;
}

export type VisitorTrafficSource =
  | 'facebook'
  | 'whatsapp'
  | 'telegram'
  | 'instagram'
  | 'linkedin'
  | 'x'
  | 'google'
  | 'direct'
  | 'other';

export type VisitorActionType =
  | 'browsing'
  | 'solar_calc'
  | 'irrigation_calc'
  | 'feedback'
  | 'registration';

export interface VisitorSessionRecord {
  id: string;
  sessionId: string;
  governorateId: string;
  dayKey: string;
  trafficSource?: VisitorTrafficSource;
  referrerHost?: string;
  calculatedSolar?: boolean;
  calculatedIrrigation?: boolean;
  submittedFeedback?: boolean;
  submittedRegistration?: boolean;
  lastAction?: VisitorActionType;
  visitedAt?: unknown;
  lastSeenAt?: unknown;
}

export interface VisitorFeedbackRecord {
  id: string;
  sessionId: string;
  rating: number;
  note: string;
  governorateId: string;
  createdAt?: unknown;
}

export interface UnlockedFarmProfile {
  fullName: string;
  phone: string;
  governorateId: string;
  localityAddress: string;
  cropOrSpecialty: string;
  season: SeasonType;
  areaDunams: number;
  irrigationSystem: IrrigationSystem;
  wellDepth: number;
  savedToCloud: boolean;
  submittedAtIso: string;
}

export interface UserProfileRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  hasCompletedRegistration: boolean;
  createdAt?: unknown;
  lastLoginAt?: unknown;
}

export type FinancialRecordType = 'income' | 'expense';

export type FinancialCategory =
  | 'pharmacy_subscription'
  | 'merchant_subscription'
  | 'solar_commission'
  | 'irrigation_commission'
  | 'other_income'
  | 'operating_expense'
  | 'marketer_allowance'
  | 'marketing_expense'
  | 'hosting_expense';

export interface FinancialRecord {
  id: string;
  recordType: FinancialRecordType;
  category: FinancialCategory;
  title: string;
  amountUsd: number;
  amountSyp: number;
  monthKey: string; // YYYY-MM
  recordDate: string; // YYYY-MM-DD
  currencyNote: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JurySnapshotRecord {
  totalVisitors: number;
  totalUsers: number;
  totalRegistrations: number;
  totalSolarCalcs: number;
  totalIrrigationCalcs: number;
  totalFeedbackCount: number;
  totalMarketCount: number;
  roleFarmers: number;
  roleEngineers: number;
  rolePharmacies: number;
  estimatedSolarKw: number;
  estimatedWaterSavingPct: number;
  estimatedFuelSavingPct: number;
  estimatedDunams: number;
  govCounts: Record<string, number>;
  updatedAt?: unknown;
}

export type ElsoLeadStatus =
  | 'new'
  | 'referred'
  | 'contracted'
  | 'commission_collected';

export interface ElsoLeadRecord {
  id: string;
  referralCode: string; // #ELSO-2026-001
  farmerName: string;
  governorateId: string;
  regionName: string;
  farmerPhone: string;
  applicationType: 'greenhouse_heating' | 'cold_storage' | 'irrigation_pumps';
  systemKw: number;
  batteryKwh: number;
  inverterKva: number;
  notes: string;
  requestDate: string; // YYYY-MM-DD
  status: ElsoLeadStatus;
  contractValueUsd: number;
  commissionUsd: number;
  commissionSyp: number;
  exchangeRateSyp: number;
  postedToFinance: boolean;
  financialRecordId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SolarProviderRecord {
  id: string;
  registrationId: string;
  ownerUid: string;
  displayName: string;
  governorateId: string;
  localityAddress: string;
  specialty: string;
  phone: string;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PartnerEfficiencyRating = 'elite' | 'compliant' | 'watchlist';

export interface PartnerCommissionRecord {
  id: string;
  registrationId: string;
  partnerCode: string;
  commissionPct: number;
  notes: string;
  marketerName?: string;
  followUpNotes?: string;
  nextRenewalDate?: string;
  efficiencyRating?: PartnerEfficiencyRating;
  updatedAt?: unknown;
}

export type PartnerAlertSeverity = 'info' | 'warning' | 'urgent';

export interface PartnerAlertRecord {
  id: string;
  registrationId: string;
  recipientUid: string;
  partnerName: string;
  governorateId: string;
  severity: PartnerAlertSeverity;
  message: string;
  acknowledged: boolean;
  acknowledgedAt?: unknown;
  createdByUid: string;
  createdAt?: unknown;
}

export type PartnerJoinRequestStatus = 'new' | 'contacted' | 'converted';

export interface PartnerJoinRequestRecord {
  id: string;
  fullName: string;
  governorateId: string;
  requestedRole: EntityType;
  phone: string;
  lat?: number;
  lng?: number;
  coverageScope?: CoverageScope;
  status: PartnerJoinRequestStatus;
  createdAt?: unknown;
}

export type DealTicketType = 'crop_supply' | 'crop_demand' | 'solar_request';
export type DealTicketUnit = 'ton' | 'kg' | 'kw';
export type DealTicketStatus = 'pending_confirmation' | 'active' | 'in_progress' | 'closed';
export type DealCommissionStatus = 'pending' | 'settling' | 'collected';

export interface DealTicketRecord {
  id: string;
  dealCode: string; // ELSO-DEAL-105
  dealType: DealTicketType;
  governorateId: string;
  regionName: string;
  itemSpecs: string;
  quantityValue: number;
  quantityUnit: DealTicketUnit;
  guidePrice: string;
  ownerName: string; // Confidential - Super Admin only
  ownerPhone: string; // Confidential - Super Admin only
  notes: string;
  status: DealTicketStatus;
  publishedToMarket: boolean;
  marketListingId: string;
  contractValueUsd?: number;
  commissionPct?: number;
  commissionUsd?: number;
  commissionSyp?: number;
  exchangeRateSyp?: number;
  commissionStatus?: DealCommissionStatus;
  postedToFinance?: boolean;
  financialRecordId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicDealActivityRecord {
  id: string;
  dealCode: string; // ELSO-DEAL-105
  dealType: DealTicketType;
  governorateId: string;
  status: DealTicketStatus;
  monthKey: string; // YYYY-MM (Damascus)
  updatedAt?: unknown;
}

export type SponsoredBannerPlacement = 'solar' | 'market' | 'both';

export interface SponsoredBannerRecord {
  id: string;
  advertiserName: string;
  promoText: string;
  governorateId: string; // 'all' or one of the 14 governorate IDs
  placement?: SponsoredBannerPlacement;
  isActive: boolean;
  expiresAtDate: string; // YYYY-MM-DD
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AdBookingRequestStatus = 'new' | 'contacted' | 'booked';

export interface AdBookingRequestRecord {
  id: string;
  companyName: string;
  businessActivity: string;
  governorateId: string;
  phone: string;
  placement: 'solar' | 'market';
  status: AdBookingRequestStatus;
  createdAt?: unknown;
}

export type SeasonalMissionStatus = 'active' | 'paused' | 'completed';

export interface SeasonalMissionRecord {
  id: string;
  title: string;
  targetCrop: string;
  targetTons: number;
  approvedTons: number;
  qualityTerms: string;
  status: SeasonalMissionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BrokerageContractSourceType = 'market_order' | 'deal_ticket' | 'standalone';
export type BrokeragePartyRole = 'sorting_center' | 'merchant';

export interface BrokerageContractTarget {
  sourceType: BrokerageContractSourceType;
  sourceId: string;
  referenceLabel?: string;
  firstPartyName?: string;
  partyName: string;
  partyRole?: BrokeragePartyRole;
  partyPhone: string;
  cropOrItem: string;
  quantityTons?: number;
  quantityText: string;
  priceText: string;
  commissionPct?: number;
  commissionAmountText?: string;
}

export interface BrokerageContractRecord {
  id: string;
  contractRef: string;
  sourceType: BrokerageContractSourceType;
  sourceId: string;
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
  signedDate: string; // YYYY-MM-DD
  signedAtIso: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ReportOrderEdition = 'executive_pdf' | 'full_b2b_data' | 'enterprise_briefing';
export type ReportOrderStatus = 'new' | 'contacted' | 'delivered';

export interface ReportOrderRecord {
  id: string;
  reportCode: 'CITRUS_FORECAST_2027_Q1';
  reportTitle: string;
  edition: ReportOrderEdition;
  buyerName: string;
  companyName: string;
  buyerPhone: string;
  buyerEmail: string;
  governorateId: string;
  notes: string;
  status: ReportOrderStatus;
  createdAt?: unknown;
}


