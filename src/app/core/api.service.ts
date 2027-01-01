import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE } from './config';
import {
  AdminAnalytics,
  AdminAuditExplorerRow,
  AdminInvoiceRow,
  AdminMe,
  AdminOverview,
  AdminPaymentAccountRow,
  AdminPaymentAccountsResponse,
  AdminPlanOrderRow,
  AdminPlanOrdersResponse,
  AdminPlatformConfigResponse,
  AdminReminderRow,
  AdminRemindersResponse,
  AppInstallsStats,
  AdminPaymentFlag,
  AdminPaymentFlagsPage,
  AdminPaymentsResponse,
  AdminTokens,
  AdminUser,
  AdminUserDetail,
  AuditRow,
  BackgroundJobsResponse,
  MoneyAuditRow,
  Paginated,
  PlanId,
  PlanPeriod,
  TeamAuditRow,
  WebhookEventRow,
} from './models';

function toParams(query: Record<string, string | number | undefined | null>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
  }
  return params;
}

/**
 * Typed client for the backend admin API (/api/v1/admin/*) — every screen reads and mutates
 * data through the Express backend, which owns authentication, authorization and the database.
 */
@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private http = inject(HttpClient);
  private base = API_BASE;

  /* ---------------- Auth ---------------- */

  login(identifier: string, password: string): Observable<AdminTokens & { user: AdminUser }> {
    return this.http.post<AdminTokens & { user: AdminUser }>(`${this.base}/auth/login`, { identifier, password });
  }

  refresh(refreshToken: string): Observable<AdminTokens> {
    return this.http.post<AdminTokens>(`${this.base}/auth/refresh`, { refreshToken });
  }

  logout(refreshToken: string): Observable<unknown> {
    return this.http.post(`${this.base}/auth/logout`, { refreshToken });
  }

  /* ---------------- Admin endpoints ---------------- */

  me(): Observable<AdminMe> {
    return this.http.get<AdminMe>(`${this.base}/admin/me`);
  }

  overview(): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(`${this.base}/admin/overview`);
  }

  appInstalls(days = 30): Observable<AppInstallsStats> {
    return this.http.get<AppInstallsStats>(`${this.base}/admin/app-installs`, { params: toParams({ days }) });
  }

  users(query: { q?: string; plan?: string; team?: string; status?: string; page?: number; limit?: number }): Observable<Paginated<AdminUser>> {
    return this.http.get<Paginated<AdminUser>>(`${this.base}/admin/users`, { params: toParams(query) });
  }

  user(id: string): Observable<AdminUserDetail> {
    return this.http.get<AdminUserDetail>(`${this.base}/admin/users/${encodeURIComponent(id)}`);
  }

  updateUserPlan(id: string, body: { plan: PlanId; period?: PlanPeriod; days?: number; note?: string }): Observable<{ user: AdminUser }> {
    return this.http.post<{ user: AdminUser }>(`${this.base}/admin/users/${encodeURIComponent(id)}/plan`, body);
  }

  invoices(query: {
    q?: string;
    status?: string;
    location?: string;
    issuer?: string;
    claimed?: string;
    deleted?: string;
    currency?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Observable<Paginated<AdminInvoiceRow>> {
    return this.http.get<Paginated<AdminInvoiceRow>>(`${this.base}/admin/invoices`, { params: toParams(query) });
  }

  payments(query: { q?: string; method?: string; type?: string; page?: number; limit?: number }): Observable<AdminPaymentsResponse> {
    return this.http.get<AdminPaymentsResponse>(`${this.base}/admin/payments`, { params: toParams(query) });
  }

  paymentFlags(query: { status?: 'open' | 'resolved' | 'all'; page?: number; limit?: number }): Observable<AdminPaymentFlagsPage> {
    return this.http.get<AdminPaymentFlagsPage>(`${this.base}/admin/payment-flags`, { params: toParams(query) });
  }

  resolveFlag(id: string, body: { resolution: 'refunded' | 'ignored'; note?: string }): Observable<{ flag: AdminPaymentFlag }> {
    return this.http.post<{ flag: AdminPaymentFlag }>(`${this.base}/admin/payment-flags/${encodeURIComponent(id)}/resolve`, body);
  }

  audit(page = 1, limit = 50): Observable<Paginated<AuditRow>> {
    return this.http.get<Paginated<AuditRow>>(`${this.base}/admin/audit`, { params: toParams({ page, limit }) });
  }

  /** Money / ownership audit trail: who, when, how much, before/after balances. */
  moneyAudit(query: { page?: number; limit?: number; action?: string } = {}): Observable<Paginated<MoneyAuditRow>> {
    return this.http.get<Paginated<MoneyAuditRow>>(`${this.base}/admin/audit/money`, { params: toParams(query) });
  }

  /** Team & locations activity trail (owner-issued location and staff changes, including generated login emails). */
  teamAudit(query: { page?: number; limit?: number; action?: string } = {}): Observable<Paginated<TeamAuditRow>> {
    return this.http.get<Paginated<TeamAuditRow>>(`${this.base}/admin/audit/team`, { params: toParams(query) });
  }

  /** Paystack webhook inbox (failed events are retried by the hourly reconcile job). */
  webhooks(query: { status?: string; page?: number; limit?: number } = {}): Observable<Paginated<WebhookEventRow>> {
    return this.http.get<Paginated<WebhookEventRow>>(`${this.base}/admin/webhooks`, { params: toParams(query) });
  }

  /** Durable outbox jobs (owner notification emails etc.) with retry/dead-letter visibility. */
  jobs(query: { status?: string; page?: number; limit?: number } = {}): Observable<BackgroundJobsResponse> {
    return this.http.get<BackgroundJobsResponse>(`${this.base}/admin/jobs`, { params: toParams(query) });
  }

  /* ---------------- Platform configuration ---------------- */

  platformConfig(): Observable<AdminPlatformConfigResponse> {
    return this.http.get<AdminPlatformConfigResponse>(`${this.base}/admin/platform/config`);
  }

  savePlatformConfig(body: { plans?: unknown; templates?: unknown[]; settings?: unknown; note?: string }): Observable<AdminPlatformConfigResponse> {
    return this.http.put<AdminPlatformConfigResponse>(`${this.base}/admin/platform/config`, body);
  }

  rollbackPlatformConfig(version: number, note = ''): Observable<AdminPlatformConfigResponse> {
    return this.http.post<AdminPlatformConfigResponse>(`${this.base}/admin/platform/config/rollback`, { version, note });
  }

  platformRevision(version: number): Observable<{ revision: { version: number; note: string; publishedAt: string; plans: Record<string, unknown>; settings: Record<string, unknown>; templates: unknown[] } }> {
    return this.http.get<{ revision: { version: number; note: string; publishedAt: string; plans: Record<string, unknown>; settings: Record<string, unknown>; templates: unknown[] } }>(`${this.base}/admin/platform/revisions/${version}`);
  }

  /* ---------------- Billing & payouts ---------------- */

  planOrders(query: { q?: string; status?: string; page?: number; limit?: number } = {}): Observable<AdminPlanOrdersResponse> {
    return this.http.get<AdminPlanOrdersResponse>(`${this.base}/admin/billing/plan-orders`, { params: toParams(query) });
  }

  verifyPlanOrder(id: string): Observable<{ order: AdminPlanOrderRow; message: string }> {
    return this.http.post<{ order: AdminPlanOrderRow; message: string }>(`${this.base}/admin/billing/plan-orders/${encodeURIComponent(id)}/verify`, {});
  }

  paymentAccounts(query: { q?: string; status?: string; page?: number; limit?: number } = {}): Observable<AdminPaymentAccountsResponse> {
    return this.http.get<AdminPaymentAccountsResponse>(`${this.base}/admin/billing/payment-accounts`, { params: toParams(query) });
  }

  syncPayoutFee(id: string): Observable<{ account: AdminPaymentAccountRow }> {
    return this.http.post<{ account: AdminPaymentAccountRow }>(`${this.base}/admin/billing/payment-accounts/${encodeURIComponent(id)}/sync-fee`, {});
  }

  setPayoutStatus(id: string, status: 'active' | 'disabled'): Observable<{ account: AdminPaymentAccountRow }> {
    return this.http.post<{ account: AdminPaymentAccountRow }>(`${this.base}/admin/billing/payment-accounts/${encodeURIComponent(id)}/status`, { status });
  }

  /* ---------------- Invoice support operations ---------------- */

  invoice(id: string): Observable<import('./models').AdminInvoiceDetail> {
    return this.http.get<import('./models').AdminInvoiceDetail>(`${this.base}/admin/invoices/${encodeURIComponent(id)}`);
  }

  invoicePdf(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/admin/invoices/${encodeURIComponent(id)}/pdf`, { responseType: 'blob' });
  }

  exportInvoicesCsv(query: Record<string, string | number | undefined | null> = {}): Observable<Blob> {
    return this.http.get(`${this.base}/admin/invoices/export.csv`, { params: toParams(query), responseType: 'blob' });
  }

  revokeInvoiceLink(id: string): Observable<{ invoice: unknown }> {
    return this.http.post<{ invoice: unknown }>(`${this.base}/admin/invoices/${encodeURIComponent(id)}/revoke-link`, {});
  }

  regenerateInvoiceLink(id: string): Observable<{ invoice: unknown }> {
    return this.http.post<{ invoice: unknown }>(`${this.base}/admin/invoices/${encodeURIComponent(id)}/regenerate-link`, {});
  }

  softDeleteInvoice(id: string, note = ''): Observable<{ invoice: unknown }> {
    return this.http.delete<{ invoice: unknown }>(`${this.base}/admin/invoices/${encodeURIComponent(id)}`, { body: { note } });
  }

  restoreInvoice(id: string, note = ''): Observable<{ invoice: unknown }> {
    return this.http.post<{ invoice: unknown }>(`${this.base}/admin/invoices/${encodeURIComponent(id)}/restore`, { note });
  }

  reverseInvoicePayment(invoiceId: string, paymentId: string, note = ''): Observable<{ invoice: unknown }> {
    return this.http.post<{ invoice: unknown }>(`${this.base}/admin/invoices/${encodeURIComponent(invoiceId)}/payments/${encodeURIComponent(paymentId)}/reverse`, { note });
  }

  resolveInvoiceClaim(id: string, note = ''): Observable<{ invoice: unknown }> {
    return this.http.post<{ invoice: unknown }>(`${this.base}/admin/invoices/${encodeURIComponent(id)}/claim/resolve`, { note });
  }

  /* ---------------- Reminders & queues ---------------- */

  reminders(query: {
    q?: string;
    status?: string;
    channel?: string;
    kind?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<AdminRemindersResponse> {
    return this.http.get<AdminRemindersResponse>(`${this.base}/admin/reminders`, { params: toParams(query) });
  }

  retryReminder(id: string): Observable<{ reminder: AdminReminderRow }> {
    return this.http.post<{ reminder: AdminReminderRow }>(`${this.base}/admin/reminders/${encodeURIComponent(id)}/retry`, {});
  }

  runReminders(): Observable<{ summary: Record<string, number> }> {
    return this.http.post<{ summary: Record<string, number> }>(`${this.base}/admin/reminders/run`, {});
  }

  retryJob(id: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/jobs/${encodeURIComponent(id)}/retry`, {});
  }

  cancelJob(id: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/jobs/${encodeURIComponent(id)}/cancel`, {});
  }

  retryWebhook(id: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/webhooks/${encodeURIComponent(id)}/retry`, {});
  }

  /* ---------------- Business moderation ---------------- */

  updateBusinessFlags(userId: string, body: { automatedReminders?: boolean; onlinePaymentsEnabled?: boolean; verified?: boolean; verificationNote?: string; note?: string }): Observable<{ business: import('./models').AdminBusiness }> {
    return this.http.patch<{ business: import('./models').AdminBusiness }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/business`, body);
  }

  removeBusinessMedia(userId: string, kind: 'logo' | 'stamp'): Observable<{ business: import('./models').AdminBusiness }> {
    return this.http.delete<{ business: import('./models').AdminBusiness }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/media/${kind}`, { body: {} });
  }

  /* ---------------- Account & security ---------------- */

  setUserOverrides(userId: string, body: Record<string, unknown>): Observable<{ overrides: Record<string, unknown>; entitlements: unknown }> {
    return this.http.post<{ overrides: Record<string, unknown>; entitlements: unknown }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/overrides`, body);
  }

  clearUserOverrides(userId: string): Observable<{ cleared: boolean }> {
    return this.http.delete<{ cleared: boolean }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/overrides`);
  }

  suspendUser(userId: string, reason = ''): Observable<{ suspended: boolean }> {
    return this.http.post<{ suspended: boolean }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/suspend`, { reason });
  }

  reactivateUser(userId: string): Observable<{ reactivated: boolean }> {
    return this.http.post<{ reactivated: boolean }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/reactivate`, {});
  }

  revokeUserSessions(userId: string, includeStaff = false): Observable<{ revoked: number }> {
    return this.http.post<{ revoked: number }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/revoke-sessions`, { includeStaff });
  }

  forcePasswordReset(userId: string): Observable<{ forced: boolean }> {
    return this.http.post<{ forced: boolean }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/force-password-reset`, {});
  }

  verifyUserContact(userId: string, body: { phone?: boolean; email?: boolean }): Observable<{ phoneVerified: boolean; emailVerified: boolean }> {
    return this.http.post<{ phoneVerified: boolean; emailVerified: boolean }>(`${this.base}/admin/users/${encodeURIComponent(userId)}/verify-contact`, body);
  }

  exportUserData(userId: string): Observable<Blob> {
    return this.http.get(`${this.base}/admin/users/${encodeURIComponent(userId)}/export`, { responseType: 'blob' });
  }

  deleteUserAccount(userId: string, note = ''): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`${this.base}/admin/users/${encodeURIComponent(userId)}`, { body: { note } });
  }

  /* ---------------- Analytics & audit explorer ---------------- */

  analytics(days = 30): Observable<AdminAnalytics> {
    return this.http.get<AdminAnalytics>(`${this.base}/admin/analytics`, { params: toParams({ days }) });
  }

  auditExplorer(query: Record<string, string | number | undefined | null> = {}): Observable<Paginated<AdminAuditExplorerRow>> {
    return this.http.get<Paginated<AdminAuditExplorerRow>>(`${this.base}/admin/audit/explorer`, { params: toParams(query) });
  }

  auditExplorerCsv(query: Record<string, string | number | undefined | null> = {}): Observable<Blob> {
    return this.http.get(`${this.base}/admin/audit/explorer`, { params: toParams({ ...query, format: 'csv' }), responseType: 'blob' });
  }
}
