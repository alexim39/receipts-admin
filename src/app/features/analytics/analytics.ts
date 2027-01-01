import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { apiErrorMessage, feePercent, formatDate, formatMoney } from '../../core/format.utils';
import { AdminAnalytics, AdminAdvice } from '../../core/models';
import { AdminBarChartComponent, AdminDonutComponent, AdminLineChartComponent } from '../../shared/charts';

const PLAN_COLORS: Record<string, string> = {
  free: '#64748b',
  starter: '#60a5fa',
  pro: '#10b981',
  business: '#a78bfa',
};

@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [RouterLink, AdminLineChartComponent, AdminBarChartComponent, AdminDonutComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Analytics &amp; advice <span class="badge badge-green" style="vertical-align: middle">LIVE</span></h1>
        <p class="sub">
          Decision support from real app usage — finance, marketing, operations and product · auto-refreshes every 30s
          @if (data(); as d) { · snapshot {{ date(d.generatedAt, true) }} }
        </p>
      </div>
      <div class="table-actions">
        <div class="pill-tabs" role="group" aria-label="Time range">
          @for (r of ranges; track r) {
            <button type="button" class="btn btn-sm" [class.active]="days() === r" (click)="setDays(r)">
              {{ r }} days
            </button>
          }
        </div>
        <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="load()">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
      </div>
    </div>

    @if (loading() && !data()) {
      <div class="card"><div class="boot">Calculating live analytics…</div></div>
    }
    @if (error()) {
      <div class="card">
        <div class="error-box" role="alert">{{ error() }}</div>
        <button class="btn" type="button" (click)="load()">Retry</button>
      </div>
    }

    @if (data(); as d) {
      <!-- Decision advice -->
      <div class="card">
        <h2>
          What to act on now
          <span class="count">· {{ d.advice.length }} insight{{ d.advice.length === 1 ? '' : 's' }} from live data</span>
        </h2>
        <div class="advice-list">
          @for (a of d.advice; track a.id) {
            <div class="advice" [class]="'advice advice-' + a.severity">
              <div class="advice-head">
                <span [class]="'badge severity-' + a.severity">{{ severityLabel(a.severity) }}</span>
                <span class="badge badge-grey">{{ categoryLabel(a.category) }}</span>
                <span class="advice-title">{{ a.title }}</span>
              </div>
              <p class="advice-insight">{{ a.insight }}</p>
              <p class="advice-rec"><strong>Do this:</strong> {{ a.recommendation }}</p>
              <div class="advice-foot">
                <span class="muted small">Measured: <strong>{{ a.metric }}</strong></span>
                @if (a.actionPath) {
                  <a class="btn btn-sm" [routerLink]="a.actionPath" [queryParams]="a.actionQuery">{{ a.actionLabel }} →</a>
                }
              </div>
            </div>
          } @empty {
            <p class="muted" style="margin: 0">No signals need attention in this period — keep monitoring.</p>
          }
        </div>
      </div>

      <!-- KPI strip -->
      <div class="stat-grid">
        <div class="stat accent">
          <div class="label">Est. monthly revenue</div>
          <div class="value">{{ money(d.finance.mrrMinor) }}</div>
          <div class="sub">{{ d.finance.payingSubscribers }} paying · ARPU {{ money(d.finance.arpuMinor) }}</div>
        </div>
        <div class="stat">
          <div class="label">Active trials</div>
          <div class="value">{{ d.finance.trials.active }}</div>
          <div class="sub">
            {{ d.finance.trials.ending3d }} ending ≤3d · {{ rateText(d.finance.trials.conversionPct) }} converted all-time
          </div>
        </div>
        <div class="stat">
          <div class="label">New signups ({{ d.rangeDays }}d)</div>
          <div class="value">{{ d.marketing.signupsRange }}</div>
          <div class="sub">
            @if (d.marketing.signupsPrevious > 0) {
              {{ d.trends.signups.changePct ?? 0 }}% vs previous {{ d.rangeDays }} days
            } @else {
              {{ d.marketing.paidSignupsRange }} already paying
            }
          </div>
        </div>
        <div class="stat">
          <div class="label">Visit → signup</div>
          <div class="value">{{ rateText(d.marketing.visitToSignupPct) }}</div>
          <div class="sub">{{ d.marketing.visitsRange }} visits · {{ d.marketing.attributedSignups }} attributed signups</div>
        </div>
        <div class="stat">
          <div class="label">Invoices issued ({{ d.rangeDays }}d)</div>
          <div class="value">{{ d.product.invoicesInRange }}</div>
          <div class="sub">{{ d.product.activeOwners7d }} active owners in 7d · {{ d.product.activeOwners30d }} in 30d</div>
        </div>
        <div class="stat" [class.warn]="d.finance.onlinePayments.openFlags > 0 || d.finance.planOrders.failed > 0">
          <div class="label">Needs review</div>
          <div class="value">{{ d.finance.claimsOpen + d.finance.onlinePayments.openFlags + d.finance.payouts.feeMismatch + d.product.reminders.failed }}</div>
          <div class="sub">
            {{ d.finance.onlinePayments.openFlags }} flags · {{ d.finance.claimsOpen }} claims · {{ d.finance.payouts.feeMismatch }} fee drift · {{ d.product.reminders.failed }} failed reminders
          </div>
        </div>
      </div>

      <!-- Trends -->
      <div class="card">
        <h2>
          Usage trend
          <span class="count">· daily, last {{ d.rangeDays }} days (WAT)</span>
        </h2>
        <div class="grid-2">
          <div>
            <h3 class="sub-h">Signups per day</h3>
            <app-admin-line-chart [points]="signupSeries()" [height]="160" ariaLabel="Daily signups trend" />
          </div>
          <div>
            <h3 class="sub-h">Invoices &amp; receipts issued per day</h3>
            <app-admin-line-chart [points]="invoiceSeries()" color="#60a5fa" [height]="160" ariaLabel="Daily invoices trend" />
          </div>
        </div>
        <div style="margin-top: 12px">
          <h3 class="sub-h">Collected per day (payments recorded, all currencies summed in minor units)</h3>
          <app-admin-line-chart [points]="collectedSeries()" color="#fbbf24" [height]="140" [compact]="false" ariaLabel="Daily collections trend" />
        </div>
      </div>

      <div class="grid-2">
        <div>
          <!-- Finance -->
          <div class="card">
            <h2>Finance &amp; revenue</h2>
            <div class="kpi-strip">
              <div class="kpi-mini">
                <div class="k">Paying subscribers</div>
                <div class="v">{{ d.finance.payingSubscribers }}</div>
                <div class="s">{{ d.finance.expiringSoon.in7d }} renew in 7d · {{ d.finance.expiringSoon.in30d }} in 30d</div>
              </div>
              <div class="kpi-mini">
                <div class="k">Trial conversion</div>
                <div class="v">{{ rateText(d.finance.trials.conversionPct) }}</div>
                <div class="s">{{ d.finance.trials.converted }} paid of {{ d.finance.trials.usedAllTime }} trial users</div>
              </div>
              <div class="kpi-mini">
                <div class="k">Online payments (NGN)</div>
                <div class="v">{{ money(d.finance.onlinePayments.netMinor) }}</div>
                <div class="s">{{ d.finance.onlinePayments.paymentsCount }} paid · {{ d.finance.onlinePayments.openFlags }} flagged</div>
              </div>
              <div class="kpi-mini">
                <div class="k">Payout accounts</div>
                <div class="v">{{ d.finance.payouts.active }} / {{ d.finance.payouts.total }}</div>
                <div class="s">{{ d.finance.payouts.disabled }} disabled · {{ d.finance.payouts.feeMismatch }} fee mismatch</div>
              </div>
            </div>

            <h3 class="sub-h">Plan mix (paying subscribers &amp; MRR)</h3>
            <app-admin-donut
              [segments]="planSegments()"
              [centerValue]="d.finance.payingSubscribers"
              centerLabel="paying"
              ariaLabel="Paying subscribers by plan"
            />

            <h3 class="sub-h">Collections by currency (all-time &amp; this period)</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Currency</th>
                    <th class="num">Invoices</th>
                    <th class="num">Collected (all-time)</th>
                    <th class="num">Collected ({{ d.rangeDays }}d)</th>
                    <th class="num">Outstanding</th>
                  </tr>
                </thead>
                <tbody>
                  @for (c of d.finance.collections; track c.currency) {
                    <tr>
                      <td><span class="badge badge-grey">{{ c.currency }}</span></td>
                      <td class="num">{{ c.invoices }}</td>
                      <td class="num">{{ money(c.collectedMinor, c.currency) }}</td>
                      <td class="num">{{ money(c.rangeCollectedMinor, c.currency) }}</td>
                      <td class="num">{{ money(c.outstandingMinor, c.currency) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No invoices yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            <h3 class="sub-h">Payment methods (net, by currency)</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Method</th><th>Currency</th><th class="num">Payments</th><th class="num">Reversals</th><th class="num">Net</th></tr></thead>
                <tbody>
                  @for (m of d.finance.paymentMethods; track m.method + m.currency) {
                    <tr>
                      <td>{{ methodLabel(m.method) }}</td>
                      <td><span class="badge badge-grey">{{ m.currency }}</span></td>
                      <td class="num">{{ m.payments }}</td>
                      <td class="num">{{ m.reversals }}</td>
                      <td class="num">{{ money(m.netMinor, m.currency) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No payments recorded yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            @if (d.finance.planOrders.failed > 0 || d.finance.planOrders.stuck > 0) {
              <p class="hint" style="margin-top: 10px">
                <strong>Plan orders needing attention:</strong>
                {{ d.finance.planOrders.failed }} failed · {{ d.finance.planOrders.stuck }} pending &gt;15m ·
                <a routerLink="/billing">open Billing &amp; payouts →</a>
              </p>
            }
          </div>

          <!-- Product adoption -->
          <div class="card">
            <h2>Feature adoption <span class="count">· real usage</span></h2>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Feature</th><th class="num">Using</th><th>Share</th></tr></thead>
                <tbody>
                  @for (f of d.product.featureAdoption; track f.key) {
                    <tr>
                      <td>{{ f.label }}</td>
                      <td class="num">{{ f.count }} / {{ f.total }}</td>
                      <td style="min-width: 120px">
                        <div class="feature-bar">
                          <div class="feature-bar-fill" [style.width.%]="f.pct ?? 0"></div>
                        </div>
                        <span class="muted small">{{ rateText(f.pct) }}</span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <h3 class="sub-h">Most-used receipt designs</h3>
            <div class="kv">
              @for (t of d.product.templateUsage; track t.id) {
                <div class="kv-item">
                  <div class="k">{{ t.id }}</div>
                  <div class="v">{{ t.count }} <span class="muted small">· {{ rateText(t.pct) }} of businesses</span></div>
                </div>
              } @empty {
                <p class="muted small">No design data yet.</p>
              }
            </div>
          </div>

          <!-- Reminders & search misses -->
          <div class="card">
            <h2>Operations signals</h2>
            <div class="kv">
              <div class="kv-item">
                <div class="k">Reminders sent ({{ d.rangeDays }}d)</div>
                <div class="v">{{ d.product.reminders.sent }} <span class="muted small">· {{ d.product.reminders.failed }} failed</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Email / SMS reminders</div>
                <div class="v">{{ d.product.reminders.emailSent }} email · {{ d.product.reminders.smsSent }} SMS</div>
              </div>
              <div class="kv-item">
                <div class="k">Reminder SMS used this month</div>
                <div class="v">{{ d.product.smsUsage.totalUsed }} <span class="muted small">· {{ d.product.smsUsage.ownersAtCap }} at cap</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Failed logins (24h)</div>
                <div class="v">{{ d.product.queues.failedLogins24h }}</div>
              </div>
              <div class="kv-item">
                <div class="k">Webhooks failed / processing</div>
                <div class="v">{{ d.product.queues.webhooks.failed }} / {{ d.product.queues.webhooks.processing }}</div>
              </div>
              <div class="kv-item">
                <div class="k">Jobs failed / pending</div>
                <div class="v">{{ d.product.queues.jobs.failed }} / {{ d.product.queues.jobs.pending }}</div>
              </div>
            </div>
            <h3 class="sub-h">Top zero-result searches ({{ d.rangeDays }}d)</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Search query</th><th class="num">Misses</th></tr></thead>
                <tbody>
                  @for (s of d.product.searchMisses; track s.query) {
                    <tr><td>{{ s.query }}</td><td class="num">{{ s.count }}</td></tr>
                  } @empty {
                    <tr><td colspan="2" class="empty">No zero-result searches recorded.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 10px"><a routerLink="/system">Open reminders &amp; queues →</a></p>
          </div>
        </div>

        <div>
          <!-- Marketing -->
          <div class="card">
            <h2>Marketing &amp; acquisition</h2>
            <div class="kpi-strip">
              <div class="kpi-mini">
                <div class="k">Visits ({{ d.rangeDays }}d)</div>
                <div class="v">{{ d.marketing.visitsRange }}</div>
                <div class="s">{{ d.marketing.visitsTotal }} all-time</div>
              </div>
              <div class="kpi-mini">
                <div class="k">Signups ({{ d.rangeDays }}d)</div>
                <div class="v">{{ d.marketing.signupsRange }}</div>
                <div class="s">{{ d.marketing.verifiedSignupsRange }} verified</div>
              </div>
              <div class="kpi-mini">
                <div class="k">Paid conversion</div>
                <div class="v">{{ rateText(d.marketing.signupToPaidPct) }}</div>
                <div class="s">{{ d.marketing.paidSignupsRange }} new paying accounts</div>
              </div>
              <div class="kpi-mini">
                <div class="k">App installs ({{ d.rangeDays }}d)</div>
                <div class="v">{{ d.marketing.appInstalls.installed }}</div>
                <div class="s">{{ d.marketing.appInstalls.download_click }} clicks · {{ rateText(d.marketing.appInstalls.installRatePct) }}</div>
              </div>
            </div>

            <app-admin-bar-chart
              [items]="funnelItems()"
              [height]="150"
              ariaLabel="Acquisition funnel"
            />

            <h3 class="sub-h">Channel performance (signups in range)</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Channel</th><th class="num">Signups</th><th class="num">Verified</th><th class="num">Paying</th><th class="num">Paid rate</th></tr></thead>
                <tbody>
                  @for (c of d.marketing.channels; track c.key) {
                    <tr>
                      <td>{{ c.label }} <span class="muted small">· {{ c.type }}</span></td>
                      <td class="num">{{ c.signups }}</td>
                      <td class="num">{{ c.verified }}</td>
                      <td class="num">{{ c.paying }}</td>
                      <td class="num">{{ rateText(c.paidRatePct) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No attributed signups in this period.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 10px">
              Attributed signups: {{ d.marketing.attributedSignups }} ({{ d.marketing.receiptReferrals }} receipt-referral ·
              {{ d.marketing.campaignReferrals }} campaign) ·
              <a routerLink="/overview">Full attribution breakdown →</a>
            </p>
          </div>

          <!-- Trials & plan health -->
          <div class="card">
            <h2>Subscriptions &amp; trials</h2>
            <div class="kv">
              <div class="kv-item"><div class="k">Starter / Pro / Business</div><div class="v">{{ planSubscribers('starter') }} · {{ planSubscribers('pro') }} · {{ planSubscribers('business') }}</div></div>
              <div class="kv-item"><div class="k">Trials ending ≤3 days</div><div class="v">{{ d.finance.trials.ending3d }}</div></div>
              <div class="kv-item"><div class="k">Paid renewals ≤7 days</div><div class="v">{{ d.finance.expiringSoon.in7d }}</div></div>
              <div class="kv-item"><div class="k">Plan orders applied ({{ d.rangeDays }}d)</div><div class="v">{{ d.finance.planOrders.appliedInRange }}</div></div>
            </div>
            <h3 class="sub-h">Accounts by stored plan</h3>
            <app-admin-bar-chart [items]="planDistributionItems()" [height]="130" ariaLabel="Accounts by plan" />
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminAnalyticsPage implements OnInit, OnDestroy {
  private api = inject(AdminApiService);
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly ranges = [7, 30, 90];
  readonly days = signal(30);
  readonly data = signal<AdminAnalytics | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly signupSeries = computed(() => (this.data()?.trends.daily || []).map((d) => ({ label: d.date.slice(5), value: d.signups })));
  readonly invoiceSeries = computed(() => (this.data()?.trends.daily || []).map((d) => ({ label: d.date.slice(5), value: d.invoices })));
  readonly collectedSeries = computed(() =>
    (this.data()?.trends.daily || []).map((d) => ({ label: d.date.slice(5), value: Math.round((d.collectedMinor || 0) / 100) }))
  );
  readonly planSegments = computed(() => {
    const mix = this.data()?.finance.planMix || [];
    return mix.filter((p) => p.subscribers > 0).map((p) => ({
      label: p.name,
      value: p.subscribers,
      color: PLAN_COLORS[p.plan] || '#10b981',
    }));
  });
  readonly funnelItems = computed(() => {
    const m = this.data()?.marketing;
    if (!m) return [];
    return [
      { label: 'Visits', value: m.visitsRange, color: '#60a5fa' },
      { label: 'Attributed', value: m.attributedSignups, color: '#93c5fd' },
      { label: 'Signups', value: m.signupsRange, color: '#10b981' },
      { label: 'Paying', value: m.paidSignupsRange, color: '#a78bfa' },
    ];
  });
  readonly planDistributionItems = computed(() =>
    (this.data()?.finance.planDistribution || []).map((p) => ({
      label: p.name,
      value: p.accounts,
      color: PLAN_COLORS[p.plan] || '#10b981',
    }))
  );

  ngOnInit(): void {
    this.load();
    this.timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!this.loading()) this.load(true);
    }, 30000);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setDays(days: number): void {
    this.days.set(days);
    this.load();
  }

  load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.error.set('');
    }
    this.api.analytics(this.days()).subscribe({
      next: (d) => {
        this.data.set(d);
        this.error.set('');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        if (!silent || !this.data()) this.error.set(apiErrorMessage(err, 'Could not load analytics.'));
        this.loading.set(false);
      },
    });
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency);
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }

  rateText(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return `${Number(value).toFixed(1).replace(/\.0$/, '')}%`;
  }

  severityLabel(severity: string): string {
    const labels: Record<string, string> = { critical: 'Critical', warning: 'Warning', opportunity: 'Opportunity', info: 'Info' };
    return labels[severity] || severity;
  }

  categoryLabel(category: string): string {
    const labels: Record<string, string> = {
      finance: 'Finance',
      marketing: 'Marketing',
      operations: 'Operations',
      product: 'Product',
      security: 'Security',
    };
    return labels[category] || category;
  }

  methodLabel(method: string): string {
    const labels: Record<string, string> = { cash: 'Cash', transfer: 'Bank transfer', pos: 'POS', online: 'Online (Paystack)', other: 'Other' };
    return labels[method] || method;
  }

  planSubscribers(plan: string): number {
    return (this.data()?.finance.planMix || []).find((p) => p.plan === plan)?.subscribers || 0;
  }

  feeText(bps: number): string {
    return feePercent(bps);
  }

  adviceCount(severity: AdminAdvice['severity']): number {
    return (this.data()?.advice || []).filter((a) => a.severity === severity).length;
  }
}
