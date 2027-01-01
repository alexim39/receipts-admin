import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE } from './config';
import {
  AdminInvoiceRow,
  AdminMe,
  AdminOverview,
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

  users(query: { q?: string; plan?: string; team?: string; page?: number; limit?: number }): Observable<Paginated<AdminUser>> {
    return this.http.get<Paginated<AdminUser>>(`${this.base}/admin/users`, { params: toParams(query) });
  }

  user(id: string): Observable<AdminUserDetail> {
    return this.http.get<AdminUserDetail>(`${this.base}/admin/users/${encodeURIComponent(id)}`);
  }

  updateUserPlan(id: string, body: { plan: PlanId; period?: PlanPeriod; days?: number; note?: string }): Observable<{ user: AdminUser }> {
    return this.http.post<{ user: AdminUser }>(`${this.base}/admin/users/${encodeURIComponent(id)}/plan`, body);
  }

  invoices(query: { q?: string; status?: string; page?: number; limit?: number }): Observable<Paginated<AdminInvoiceRow>> {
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
}
