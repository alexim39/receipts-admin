export type PlanId = 'free' | 'starter' | 'pro' | 'business';
export type PlanPeriod = 'monthly' | 'annual';
export type InvoiceStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type PaymentMethod = 'cash' | 'transfer' | 'pos' | 'online' | 'other';

export interface AdminTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AcquisitionInfo {
  kind: 'receipt' | 'campaign' | 'none';
  ref: string;
  referrerUserId: string | null;
  referrerBusinessId: string | null;
  referrerBusinessName: string;
  referrerSlug: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  landingPath: string;
  externalReferrer: string;
  capturedAt?: string | null;
}

export interface AdminUser {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  phoneVerified: boolean;
  role: 'user' | 'admin';
  plan: PlanId;
  planPeriod: PlanPeriod;
  planRenewsAt: string | null;
  effectivePlan: PlanId;
  planName: string;
  isTrial: boolean;
  isPaid: boolean;
  trialEndsAt: string | null;
  trialUsedAt: boolean;
  createdAt: string;
  // Optional extras on list/detail rows
  businessName?: string;
  invoiceCount?: number;
  billedMinor?: number;
  collectedMinor?: number;
  outstandingMinor?: number;
  acquisition?: AcquisitionInfo | null;
}

export interface AdminMe {
  user: AdminUser;
  planDefinitions: Record<string, unknown>;
}

export interface AdminBusiness {
  businessName: string;
  address: string;
  phones: string[];
  email: string;
  rcNumber: string;
  currencyCode: string;
  hasLogo: boolean;
  hasStamp: boolean;
  automatedReminders: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminInvoiceRow {
  id: string;
  invoiceNumber: string;
  receiptNumber: string | null;
  documentType: 'INVOICE' | 'RECEIPT';
  status: InvoiceStatus;
  grandTotalMinor: number;
  amountPaidMinor: number;
  balanceDueMinor: number;
  currencyCode: string;
  customerName: string;
  businessName?: string;
  ownerId?: string;
  ownerName?: string;
  ownerPhone?: string;
  isDeleted?: boolean;
  finalizedAt?: string | null;
}

export interface AdminReminderRow {
  id: string;
  kind: string;
  channel: string;
  status: string;
  invoiceId: string;
  createdAt: string;
}

export interface AdminUserDetail {
  user: AdminUser;
  business: AdminBusiness | null;
  recentInvoices: AdminInvoiceRow[];
  reminders: AdminReminderRow[];
}

export interface PlanCount {
  count: number;
  activePaid: number;
  trialing: number;
}

export interface BreakerView {
  status: 'closed' | 'open' | 'half-open' | string;
  failures: number;
  lastError: string;
  lastSuccessAt?: string | null;
  nextAttemptAt?: string | null;
}

export interface AdminServices {
  db: boolean;
  sms: {
    provider: string;
    configured: boolean;
    senderId: string;
    sandbox: boolean;
    otpGateway?: string;
    reminderGateway?: string;
  };
  email: string;
  payments: string;
  storage: string;
  onlinePayments: boolean;
  dbState?: string;
  pdf?: string;
  circuitBreakers?: Record<string, BreakerView | null>;
}

export interface AdminOverviewHealth {
  ok: boolean;
  status: 'ok' | 'degraded' | string;
  time: string;
  dbState: string;
  circuitBreakers: Record<string, BreakerView | null>;
}

export interface AdminOverviewFailures {
  webhooks: { failed: number; retryable: number; processing: number; processed24h: number };
  jobs: { pending: number; processing: number; done: number; failed: number };
  paymentFlags: { open: number };
  total: number;
}

export interface PaymentsByMethod {
  method: string;
  netMinor: number;
  payments: number;
  reversals: number;
}

export interface OnlineSummary {
  grossMinor: number;
  refundsMinor: number;
  netMinor: number;
  estimatedFeesMinor: number;
  paymentsCount: number;
  reversalsCount: number;
  openFlags: number;
}

export interface ReferrerRow {
  userId: string;
  businessName: string;
  visits: number;
  signups: number;
  verified: number;
  paying: number;
}

export interface CampaignRow {
  ref: string;
  visits: number;
  signups: number;
  verified: number;
  paying: number;
}

export interface UtmRow {
  source: string;
  visits: number;
  signups: number;
  verified: number;
  paying: number;
}

export interface AcquisitionOverview {
  attributed: number;
  verified: number;
  receiptReferrals: number;
  campaignReferrals: number;
  paying: number;
  visits: number;
  visits30d: number;
  topReferrers: ReferrerRow[];
  topCampaigns: CampaignRow[];
  topUtmSources: UtmRow[];
}

export interface InstallMetricBucket {
  total: number;
  today: number;
  last7d: number;
  last30d: number;
  uniqueDevices: number;
}

export interface AppInstallPromptSummary {
  accepted: number;
  dismissed: number;
  accepted30d: number;
  dismissed30d: number;
  acceptRate: number | null;
}

export interface AppInstallSummary {
  downloads: InstallMetricBucket;
  installs: InstallMetricBucket;
  standaloneLaunches: InstallMetricBucket;
  guideOpens: InstallMetricBucket;
  prompts: AppInstallPromptSummary;
  uniqueDevices: number;
  installRate: number | null;
}

export interface AppInstallPlatformRow {
  platform: string;
  downloadClicks: number;
  guideOpens: number;
  promptAccepted: number;
  promptDismissed: number;
  installed: number;
  standaloneLaunches: number;
  uniqueDevices: number;
  lastEventAt: string | null;
}

export interface AppInstallDailyRow {
  day: string;
  downloadClicks: number;
  guideOpens: number;
  promptAccepted: number;
  promptDismissed: number;
  installs: number;
  standaloneLaunches: number;
}

export interface AppInstallEventRow {
  id: string;
  event: string;
  platform: string;
  source: string;
  path: string;
  userId: string | null;
  userName: string;
  userPhone: string;
  businessName: string;
  createdAt: string;
}

export interface AppInstallsStats {
  generatedAt: string;
  summary: AppInstallSummary;
  byPlatform: AppInstallPlatformRow[];
  daily: AppInstallDailyRow[];
  recentEvents: AppInstallEventRow[];
  note: string;
}

export interface AuditRow {
  id: string;
  adminName: string;
  adminPhone?: string;
  action: string;
  targetType: string;
  targetId: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface AdminOverview {
  generatedAt: string;
  users: {
    total: number;
    verified: number;
    new7d: number;
    new30d: number;
    trialUsed: number;
    activeTrials: number;
    payingSubscribers: number;
  };
  plans: Record<PlanId, PlanCount>;
  acquisition: AcquisitionOverview;
  revenue: { mrrMinor: number; currency: string; note: string };
  invoices: {
    total: number;
    last30d: number;
    totalBilledMinor: number;
    totalCollectedMinor: number;
    outstandingMinor: number;
    paid: number;
    partial: number;
    unpaid: number;
    claimed: number;
  };
  paymentsByMethod: PaymentsByMethod[];
  onlinePayments: OnlineSummary;
  appInstalls: AppInstallSummary;
  reminders: { email30d: number; sms30d: number };
  services: AdminServices;
  health?: AdminOverviewHealth;
  failures?: AdminOverviewFailures;
  recentUsers: AdminUser[];
  recentAudit: AuditRow[];
}

export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminPaymentRow {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  receiptNumber: string | null;
  documentType: 'INVOICE' | 'RECEIPT';
  invoiceStatus: InvoiceStatus;
  customerName: string;
  businessName: string;
  currencyCode: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  isDeleted: boolean;
  amountMinor: number;
  type: 'payment' | 'reversal';
  method: PaymentMethod;
  reference: string;
  provider: string;
  providerReference: string;
  providerEventId: string;
  platformFeeMinor: number | null;
  reversalOf: string | null;
  paidAt: string;
}

export interface AdminPaymentsResponse extends Paginated<AdminPaymentRow> {
  summary: OnlineSummary;
}

export interface AdminPaymentFlag {
  id: string;
  kind: 'overpayment' | 'invoice_mismatch' | 'invalid_payment';
  provider: string;
  reference: string;
  invoiceId: string | null;
  invoiceNumber: string;
  businessId: string | null;
  userId: string | null;
  customerName: string;
  amountMinor: number;
  currency: string;
  details: Record<string, unknown>;
  status: 'open' | 'resolved';
  resolution: '' | 'refunded' | 'ignored';
  note: string;
  resolvedByName: string;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AdminPaymentFlagsPage extends Paginated<AdminPaymentFlag> {
  counts: { open: number; resolved: number };
}

export interface MoneyAuditRow {
  id: string;
  actorId: string | null;
  actorType: 'user' | 'admin' | 'system' | 'public';
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  invoiceId: string | null;
  invoiceNumber: string;
  businessId: string | null;
  amountMinor: number | null;
  currencyCode: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  meta: Record<string, unknown>;
  requestId: string;
  createdAt: string;
}

export interface WebhookEventRow {
  id: string;
  eventId: string;
  type: string;
  status: 'received' | 'processing' | 'processed' | 'failed';
  attempts: number;
  lastError: string;
  processedAt: string | null;
  createdAt: string;
}

export interface BackgroundJobRow {
  id: string;
  type: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  attempts: number;
  maxAttempts: number;
  tag: string;
  invoiceId: string | null;
  nextRunAt: string | null;
  lockedAt: string | null;
  lastError: string;
  createdAt: string;
  completedAt: string | null;
}

export interface BackgroundJobsResponse extends Paginated<BackgroundJobRow> {
  counts: { pending: number; processing: number; done: number; failed: number };
}
