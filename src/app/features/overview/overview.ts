import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import {
  acquisitionBadgeClass,
  acquisitionLabel,
  apiErrorMessage,
  formatDate,
  formatMoney,
  planBadgeClass,
  planLabel,
} from '../../core/format.utils';
import { AcquisitionInfo, AdminAnalytics, AdminOverview, AdminUser, BreakerView } from '../../core/models';
import { AdminLineChartComponent } from '../../shared/charts';

@Component({
  selector: 'app-admin-overview',
  standalone: true,
  imports: [RouterLink, AdminLineChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Overview</h1>
        <p class="sub">Live snapshot of Receipts.online — users, plans, invoices, payments, health and failures · auto-refreshes every 30s.</p>
      </div>
      <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="load()">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
    </div>

    @if (loading() && !data()) {
      <div class="card"><div class="boot">Loading overview…</div></div>
    }

    @if (error()) {
      <div class="card">
        <h2>We couldn't load the overview</h2>
        <p class="muted">{{ error() }}</p>
        <button class="btn" type="button" (click)="load()">Retry</button>
      </div>
    }

    @if (data(); as d) {
      <div class="stat-grid">
        <div class="stat accent">
          <div class="label">Est. monthly revenue</div>
          <div class="value">{{ money(d.revenue.mrrMinor, d.revenue.currency) }}</div>
          <div class="sub">{{ d.users.payingSubscribers }} paying subscriber{{ d.users.payingSubscribers === 1 ? '' : 's' }} · list price</div>
        </div>
        <div class="stat">
          <div class="label">Users</div>
          <div class="value">{{ d.users.total }}</div>
          <div class="sub">{{ d.users.verified }} verified · {{ d.users.new30d }} new in 30 days</div>
        </div>
        <div class="stat">
          <div class="label">Active Pro trials</div>
          <div class="value">{{ d.users.activeTrials }}</div>
          <div class="sub">{{ d.users.trialUsed }} trials started all-time</div>
        </div>
        <div class="stat">
          <div class="label">Invoices issued</div>
          <div class="value">{{ d.invoices.total }}</div>
          <div class="sub">{{ d.invoices.last30d }} in the last 30 days</div>
        </div>
        <div class="stat">
          <div class="label">Billed all-time</div>
          <div class="value">{{ money(d.invoices.totalBilledMinor) }}</div>
          <div class="sub">{{ d.invoices.paid }} paid · {{ d.invoices.partial }} partial · {{ d.invoices.unpaid }} unpaid</div>
        </div>
        <div class="stat">
          <div class="label">Collected</div>
          <div class="value">{{ money(d.invoices.totalCollectedMinor) }}</div>
          <div class="sub">{{ money(d.invoices.outstandingMinor) }} still owed</div>
        </div>
        <div class="stat">
          <div class="label">Reminders sent (30d)</div>
          <div class="value">{{ d.reminders.email30d + d.reminders.sms30d }}</div>
          <div class="sub">{{ d.reminders.email30d }} email · {{ d.reminders.sms30d }} SMS</div>
        </div>
        <div class="stat" [class.warn]="d.onlinePayments.openFlags > 0">
          <div class="label">Online payments (net)</div>
          <div class="value">{{ money(d.onlinePayments.netMinor) }}</div>
          <div class="sub">
            {{ d.onlinePayments.paymentsCount }} paid · {{ money(d.onlinePayments.estimatedFeesMinor) }} fees ·
            {{ d.onlinePayments.openFlags }} flagged
          </div>
        </div>
        <div class="stat">
          <div class="label">App installs</div>
          <div class="value">{{ d.appInstalls.installs.total }}</div>
          <div class="sub">
            {{ d.appInstalls.downloads.total }} download clicks · {{ d.appInstalls.installs.last30d }} new in 30 days
          </div>
        </div>
        <div class="stat">
          <div class="label">Businesses using team</div>
          <div class="value">{{ d.team.businessesUsingTeam }}</div>
          <div class="sub">{{ d.team.staffTotal }} staff logins · {{ d.team.locationsTotal }} locations</div>
        </div>
      </div>

      <div class="card">
        <div class="toolbar" style="margin-bottom: 6px">
          <h2 class="sub-h" style="margin: 0">Decision insights <span class="muted small">· generated live from app usage</span></h2>
          <a class="btn btn-sm" routerLink="/analytics">Open full analytics &amp; advice →</a>
        </div>
        @if (analytics(); as a) {
          <div class="grid-2">
            <div>
              <div class="advice-list">
                @for (adv of topAdvice(); track adv.id) {
                  <div class="advice" [class]="'advice advice-' + adv.severity">
                    <div class="advice-head">
                      <span [class]="'badge severity-' + adv.severity">{{ adv.severity }}</span>
                      <span class="advice-title">{{ adv.title }}</span>
                    </div>
                    <p class="advice-rec">{{ adv.recommendation }}</p>
                    <div class="advice-foot">
                      <span class="muted small">{{ adv.metric }}</span>
                      @if (adv.actionPath) {
                        <a class="btn btn-sm" [routerLink]="adv.actionPath" [queryParams]="adv.actionQuery">{{ adv.actionLabel }} →</a>
                      }
                    </div>
                  </div>
                } @empty {
                  <p class="muted small" style="margin: 0">No warnings — all monitored signals look healthy.</p>
                }
              </div>
            </div>
            <div>
              <h3 class="sub-h">Signups <span class="muted small">· last 30 days</span></h3>
              <app-admin-line-chart [points]="signupSpark()" [height]="130" ariaLabel="Daily signups last 30 days" />
              <h3 class="sub-h">Invoices issued <span class="muted small">· last 30 days</span></h3>
              <app-admin-line-chart [points]="invoiceSpark()" color="#60a5fa" [height]="110" [compact]="true" ariaLabel="Daily invoices last 30 days" />
            </div>
          </div>
        } @else {
          <p class="muted small" style="margin: 0">Loading live insights…</p>
        }
      </div>

      <div class="grid-2">
        <div>
          <!-- ============ Signup attribution ============ -->
          <div class="card">
            <h2>Where signups come from</h2>
            <div class="kv" style="margin-bottom: 12px">
              <div class="kv-item"><div class="k">Attributed signups</div><div class="v">{{ d.acquisition.attributed }}</div></div>
              <div class="kv-item"><div class="k">Receipt referrals</div><div class="v">{{ d.acquisition.receiptReferrals }}</div></div>
              <div class="kv-item"><div class="k">Campaign links</div><div class="v">{{ d.acquisition.campaignReferrals }}</div></div>
              <div class="kv-item"><div class="k">Attributed visits</div><div class="v">{{ d.acquisition.visits30d }} <span class="muted small">/ {{ d.acquisition.visits }} all-time</span></div></div>
              <div class="kv-item"><div class="k">Visit → signup</div><div class="v">{{ convRate(d.acquisition.visits, d.acquisition.attributed) }}</div></div>
              <div class="kv-item"><div class="k">Attributed paying</div><div class="v">{{ d.acquisition.paying }}</div></div>
            </div>

            <h3 class="sub-h">Top referring businesses <span class="muted small">· from receipt-link footers</span></h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Business</th><th class="num">Visits</th><th class="num">Signups</th><th class="num">Verified</th><th class="num">Paying</th></tr>
                </thead>
                <tbody>
                  @for (r of d.acquisition.topReferrers; track r.userId) {
                    <tr>
                      <td><a [routerLink]="['/users', r.userId]">{{ r.businessName || 'Business' }}</a></td>
                      <td class="num">{{ r.visits }}</td>
                      <td class="num">{{ r.signups }}</td>
                      <td class="num">{{ r.verified }}</td>
                      <td class="num">{{ r.paying }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No receipt-link referrals yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            <h3 class="sub-h">Top campaign links</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Campaign ref</th><th class="num">Visits</th><th class="num">Signups</th><th class="num">Verified</th><th class="num">Paying</th></tr>
                </thead>
                <tbody>
                  @for (c of d.acquisition.topCampaigns; track c.ref) {
                    <tr>
                      <td class="mono">{{ c.ref }}</td>
                      <td class="num">{{ c.visits }}</td>
                      <td class="num">{{ c.signups }}</td>
                      <td class="num">{{ c.verified }}</td>
                      <td class="num">{{ c.paying }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No campaign links yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            <h3 class="sub-h">UTM sources</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Source</th><th class="num">Visits</th><th class="num">Signups</th><th class="num">Verified</th><th class="num">Paying</th></tr>
                </thead>
                <tbody>
                  @for (u of d.acquisition.topUtmSources; track u.source) {
                    <tr>
                      <td class="mono">{{ u.source }}</td>
                      <td class="num">{{ u.visits }}</td>
                      <td class="num">{{ u.signups }}</td>
                      <td class="num">{{ u.verified }}</td>
                      <td class="num">{{ u.paying }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No UTM traffic yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 10px">
              Free-plan public receipts link their footer to <span class="mono">/?ref=&lt;slug&gt;</span>. Use
              <span class="mono">/?ref=instagram</span> or <span class="mono">?utm_source=…</span> on campaign links.
            </p>
          </div>

          <!-- ============ Recent signups ============ -->
          <div class="card">
            <h2>Recent signups <span class="count">· latest 8</span></h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>User</th><th>Business</th><th>Came from</th><th>Plan</th><th class="num">Joined</th></tr>
                </thead>
                <tbody>
                  @for (u of d.recentUsers; track u.id) {
                    <tr>
                      <td>
                        <a [routerLink]="['/users', u.id]">{{ u.fullName }}</a>
                        <div class="muted small">{{ u.phone }}@if (u.email) { · {{ u.email }} }</div>
                      </td>
                      <td>{{ u.businessName || '—' }}</td>
                      <td><span [class]="acqClass(u.acquisition)" [title]="acqLabel(u.acquisition)">{{ acqLabel(u.acquisition) }}</span></td>
                      <td><span [class]="planClass(u)">{{ planText(u) }}</span></td>
                      <td class="num">{{ date(u.createdAt) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No users yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 10px"><a routerLink="/users">View all users →</a></p>
          </div>

          <!-- ============ Payments by method ============ -->
          <div class="card">
            <h2>Payments recorded by owners</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Method</th><th class="num">Payments</th><th class="num">Reversals</th><th class="num">Net collected</th></tr>
                </thead>
                <tbody>
                  @for (m of d.paymentsByMethod; track m.method + (m.currency || 'NGN')) {
                    <tr>
                      <td>{{ methodLabel(m.method) }} <span class="badge badge-grey">{{ m.currency || 'NGN' }}</span></td>
                      <td class="num">{{ m.payments }}</td>
                      <td class="num">{{ m.reversals }}</td>
                      <td class="num">{{ money(m.netMinor, m.currency || 'NGN') }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="empty">No payments recorded yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- ============ Recent admin actions ============ -->
          <div class="card">
            <h2>Recent admin actions</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>When</th><th>Admin</th><th>Action</th><th>Details</th></tr>
                </thead>
                <tbody>
                  @for (a of d.recentAudit; track a.id) {
                    <tr>
                      <td class="small">{{ date(a.createdAt, true) }}</td>
                      <td>{{ a.adminName || '—' }}</td>
                      <td class="mono">{{ a.action }}</td>
                      <td class="small muted">{{ shortJson(a.meta) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="empty">No admin actions recorded yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <!-- ============ Plans ============ -->
          <div class="card">
            <h2>Plans</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Plan</th><th class="num">Accounts</th><th class="num">Active paid</th><th class="num">Trialing</th></tr>
                </thead>
                <tbody>
                  <tr><td>Free</td><td class="num">{{ d.plans.free.count }}</td><td class="num">{{ d.plans.free.activePaid }}</td><td class="num">{{ d.plans.free.trialing }}</td></tr>
                  <tr><td>Starter</td><td class="num">{{ d.plans.starter.count }}</td><td class="num">{{ d.plans.starter.activePaid }}</td><td class="num">{{ d.plans.starter.trialing }}</td></tr>
                  <tr><td>Pro</td><td class="num">{{ d.plans.pro.count }}</td><td class="num">{{ d.plans.pro.activePaid }}</td><td class="num">{{ d.plans.pro.trialing }}</td></tr>
                  <tr><td>Business</td><td class="num">{{ d.plans.business.count }}</td><td class="num">{{ d.plans.business.activePaid }}</td><td class="num">{{ d.plans.business.trialing }}</td></tr>
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 10px">{{ d.revenue.note }}</p>
          </div>

          <!-- ============ Collections by currency ============ -->
          <div class="card">
            <h2>Collections by currency</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Currency</th><th class="num">Invoices</th><th class="num">Billed</th><th class="num">Collected</th><th class="num">Outstanding</th></tr>
                </thead>
                <tbody>
                  @for (c of d.invoices.byCurrency || []; track c.currency) {
                    <tr>
                      <td><span class="badge badge-grey">{{ c.currency }}</span></td>
                      <td class="num">{{ c.total }}</td>
                      <td class="num">{{ money(c.totalBilledMinor, c.currency) }}</td>
                      <td class="num">{{ money(c.totalCollectedMinor, c.currency) }}</td>
                      <td class="num">{{ money(c.outstandingMinor, c.currency) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No finalized invoices yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 8px">
              Top stat cards show the NGN bucket. Online payments: NGN {{ money(d.onlinePayments.netMinor) }}
              @for (o of d.onlinePayments.byCurrency || []; track o.currency) {
                @if (o.currency !== 'NGN') { · {{ o.currency }} {{ money(o.netMinor, o.currency) }} }
              }
            </p>
          </div>

          <!-- ============ Team & locations ============ -->
          <div class="card">
            <h2>Team &amp; locations</h2>
            <div class="kv">
              <div class="kv-item">
                <div class="k">Using team features</div>
                <div class="v">
                  {{ d.team.businessesUsingTeam }}
                  <span class="muted small">of {{ d.team.eligibleOwners }} eligible owner{{ d.team.eligibleOwners === 1 ? '' : 's' }}</span>
                </div>
              </div>
              <div class="kv-item">
                <div class="k">Staff logins</div>
                <div class="v">
                  {{ d.team.staffTotal }}
                  <span class="muted small">· {{ d.team.activeStaff }} active · {{ d.team.disabledStaff }} disabled</span>
                </div>
              </div>
              <div class="kv-item">
                <div class="k">Locations</div>
                <div class="v">
                  {{ d.team.locationsTotal }}
                  <span class="muted small">in {{ d.team.businessesWithLocations }} business{{ d.team.businessesWithLocations === 1 ? '' : 'es' }}</span>
                </div>
              </div>
              <div class="kv-item">
                <div class="k">Auto-generated emails</div>
                <div class="v">{{ d.team.autoGeneratedEmails }} <span class="muted small">login-only staff</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Temp passwords pending</div>
                <div class="v">{{ d.team.pendingFirstLogin }} <span class="muted small">first login not completed</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Limits per business</div>
                <div class="v">{{ d.team.limits.staff }} staff · {{ d.team.limits.locations }} locations</div>
              </div>
            </div>
            <p class="hint" style="margin-top: 10px">
              Unlocked on Business ({{ d.team.businessesWithStaff }} business{{ d.team.businessesWithStaff === 1 ? '' : 'es' }}
              with staff) or during the active 14-day Pro trial. Staff logins inherit the owner’s plan.
              <a routerLink="/users">Review users →</a>
            </p>
          </div>

          <!-- ============ Online payments reconciliation summary ============ -->
          <div class="card">
            <h2>Online payments — reconciliation</h2>
            <div class="kv">
              <div class="kv-item"><div class="k">Online collected (gross)</div><div class="v">{{ money(d.onlinePayments.grossMinor) }}</div></div>
              <div class="kv-item"><div class="k">Refunds / reversals</div><div class="v">{{ money(d.onlinePayments.refundsMinor) }}</div></div>
              <div class="kv-item"><div class="k">Net online</div><div class="v">{{ money(d.onlinePayments.netMinor) }}</div></div>
              <div class="kv-item"><div class="k">Est. platform fees</div><div class="v">{{ money(d.onlinePayments.estimatedFeesMinor) }}</div></div>
              <div class="kv-item"><div class="k">Online payments</div><div class="v">{{ d.onlinePayments.paymentsCount }} paid · {{ d.onlinePayments.reversalsCount }} reversed</div></div>
              <div class="kv-item"><div class="k">Flagged for review</div><div class="v">{{ d.onlinePayments.openFlags }}</div></div>
            </div>
            <p class="hint" style="margin-top: 10px">
              <a routerLink="/payments">Open payments &amp; flagged list →</a>
            </p>
          </div>

          <!-- ============ App downloads & installs ============ -->
          <div class="card">
            <h2>App downloads &amp; installs</h2>
            <div class="kv">
              <div class="kv-item"><div class="k">Installed devices</div><div class="v">{{ d.appInstalls.installs.total }} <span class="muted small">· {{ d.appInstalls.installs.last30d }} new in 30d</span></div></div>
              <div class="kv-item"><div class="k">Download clicks</div><div class="v">{{ d.appInstalls.downloads.total }} <span class="muted small">· {{ d.appInstalls.downloads.uniqueDevices }} devices</span></div></div>
              <div class="kv-item"><div class="k">Install rate</div><div class="v">{{ rateText(d.appInstalls.installRate) }} <span class="muted small">· {{ d.appInstalls.prompts.accepted }} prompts accepted</span></div></div>
              <div class="kv-item"><div class="k">Installed app launches</div><div class="v">{{ d.appInstalls.standaloneLaunches.total }} <span class="muted small">· {{ d.appInstalls.standaloneLaunches.uniqueDevices }} devices</span></div></div>
              <div class="kv-item"><div class="k">Install guides opened</div><div class="v">{{ d.appInstalls.guideOpens.total }}</div></div>
              <div class="kv-item"><div class="k">Tracked devices</div><div class="v">{{ d.appInstalls.uniqueDevices }}</div></div>
            </div>
            <p class="hint" style="margin-top: 10px">
              <a routerLink="/app-installs">Open app download &amp; install stats →</a>
            </p>
          </div>

          <!-- ============ System health & failures ============ -->
          @if (d.health && d.failures) {
            <div class="card" [class.warn]="!d.health.ok || d.failures.total > 0">
              <h2>
                System health &amp; failures
                <span
                  [class]="d.health.ok ? 'badge badge-green' : 'badge badge-red'"
                  style="margin-left: 6px"
                >{{ d.health.ok ? 'Healthy' : 'Degraded' }}</span>
                @if (d.failures.total > 0) {
                  <span class="badge badge-red" style="margin-left: 6px">{{ d.failures.total }} need{{ d.failures.total === 1 ? 's' : '' }} attention</span>
                }
              </h2>
              <div class="kv">
                <div class="kv-item">
                  <div class="k">Database ping</div>
                  <div class="v"><span [class]="d.health.dbState === 'up' ? 'badge badge-green' : 'badge badge-red'">{{ d.health.dbState === 'up' ? 'Up' : 'Down' }}</span></div>
                </div>
                <div class="kv-item">
                  <div class="k">Payment flags open</div>
                  <div class="v">
                    <span [class]="d.failures.paymentFlags.open > 0 ? 'badge badge-amber' : 'badge badge-green'">{{ d.failures.paymentFlags.open }}</span>
                  </div>
                </div>
                <div class="kv-item">
                  <div class="k">Webhooks</div>
                  <div class="v">
                    <span [class]="d.failures.webhooks.failed > 0 ? 'badge badge-red' : 'badge badge-green'">{{ d.failures.webhooks.failed }} failed</span>
                    <span class="muted small">· {{ d.failures.webhooks.retryable }} retryable · {{ d.failures.webhooks.processing }} processing · {{ d.failures.webhooks.processed24h }} processed (24h)</span>
                  </div>
                </div>
                <div class="kv-item">
                  <div class="k">Background jobs</div>
                  <div class="v">
                    <span [class]="d.failures.jobs.failed > 0 ? 'badge badge-red' : 'badge badge-green'">{{ d.failures.jobs.failed }} failed</span>
                    <span class="muted small">· {{ d.failures.jobs.pending }} pending · {{ d.failures.jobs.processing }} processing · {{ d.failures.jobs.done }} done</span>
                  </div>
                </div>
                @for (b of breakers(d.health.circuitBreakers); track b.name) {
                  <div class="kv-item">
                    <div class="k">{{ b.label }} circuit</div>
                    <div class="v">
                      <span [class]="breakerClass(b.status)">{{ b.status }}</span>
                      @if (b.failures > 0) {
                        <span class="muted small">· {{ b.failures }} failure{{ b.failures === 1 ? '' : 's' }}</span>
                      }
                      @if (b.lastError) {
                        <div class="muted small">{{ b.lastError }}</div>
                      }
                    </div>
                  </div>
                }
              </div>
              <p class="hint" style="margin-top: 10px">
                <a routerLink="/system">Open webhooks &amp; jobs →</a> · <a routerLink="/payments">Review flagged payments →</a> ·
                <a routerLink="/audit">Money audit →</a>
              </p>
            </div>
          }

          <!-- ============ Services ============ -->
          <div class="card">
            <h2>Services</h2>
            <div class="kv">
              <div class="kv-item">
                <div class="k">Database</div>
                <div class="v"><span [class]="d.services.db ? 'badge badge-green' : 'badge badge-red'">{{ d.services.db ? 'Connected' : 'Disconnected' }}</span></div>
              </div>
              <div class="kv-item">
                <div class="k">SMS (BulkSMSNigeria)</div>
                <div class="v">
                  <span [class]="d.services.sms.configured ? 'badge badge-green' : 'badge badge-red'">{{ d.services.sms.configured ? d.services.sms.senderId || 'configured' : 'not configured' }}</span>
                  @if (d.services.sms.sandbox) { <span class="badge badge-amber">sandbox</span> }
                </div>
              </div>
              <div class="kv-item">
                <div class="k">Email</div>
                <div class="v"><span [class]="d.services.email === 'smtp' ? 'badge badge-green' : 'badge badge-red'">{{ d.services.email === 'smtp' ? 'SMTP' : 'console only' }}</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Paystack</div>
                <div class="v"><span [class]="d.services.payments === 'configured' ? 'badge badge-green' : 'badge badge-red'">{{ d.services.payments === 'configured' ? 'Configured' : 'disabled' }}</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Image storage</div>
                <div class="v"><span [class]="d.services.storage === 'cloudinary' ? 'badge badge-green' : 'badge badge-red'">{{ d.services.storage === 'cloudinary' ? 'Cloudinary' : 'local disk' }}</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Online payments</div>
                <div class="v"><span [class]="d.services.onlinePayments ? 'badge badge-green' : 'badge badge-red'">{{ d.services.onlinePayments ? 'Live' : 'disabled' }}</span></div>
              </div>
            </div>
          </div>

          <!-- ============ Quick links ============ -->
          <div class="card">
            <h2>Quick links</h2>
            <p class="small"><a routerLink="/users">Manage users &amp; plans →</a></p>
            <p class="small"><a routerLink="/payments">Reconcile payments &amp; flags →</a></p>
            <p class="small"><a routerLink="/app-installs">Track app downloads &amp; installs →</a></p>
            <p class="small"><a routerLink="/invoices">Browse all invoices →</a></p>
            <p class="small"><a routerLink="/audit">Review the audit log →</a></p>
            <p class="hint" style="margin-top: 8px">Snapshot generated {{ date(d.generatedAt, true) }} · auto-refreshes every 30s.</p>
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminOverviewPage implements OnInit, OnDestroy {
  private api = inject(AdminApiService);
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  readonly data = signal<AdminOverview | null>(null);
  readonly analytics = signal<AdminAnalytics | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly topAdvice = computed(() => (this.analytics()?.advice || []).slice(0, 4));
  readonly signupSpark = computed(() => (this.analytics()?.trends.daily || []).map((d) => ({ label: d.date.slice(5), value: d.signups })));
  readonly invoiceSpark = computed(() => (this.analytics()?.trends.daily || []).map((d) => ({ label: d.date.slice(5), value: d.invoices })));

  ngOnInit(): void {
    this.load();
    // Silent auto-refresh keeps health/failure counters current without a manual reload.
    this.refreshTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!this.loading()) this.load(true);
    }, 30000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = null;
  }

  load(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.error.set('');
    }
    this.loadAnalytics(silent);
    this.api.overview().subscribe({
      next: (d) => {
        this.data.set(d);
        this.error.set('');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        // Silent refreshes keep the last good snapshot on screen instead of flashing an error card.
        if (!silent || !this.data()) this.error.set(apiErrorMessage(err, 'Could not load the overview.'));
        this.loading.set(false);
      },
    });
  }

  private loadAnalytics(silent = false): void {
    this.api.analytics(30).subscribe({
      next: (a) => this.analytics.set(a),
      error: () => {
        if (!silent) this.analytics.set(null);
      },
    });
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency);
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }

  planClass(u: AdminUser): string {
    if (u.isTrial) return 'badge badge-amber';
    return planBadgeClass(u.effectivePlan || u.plan);
  }

  planText(u: AdminUser): string {
    if (u.isTrial) return 'Pro trial';
    return planLabel(u.effectivePlan || u.plan);
  }

  acqLabel(acq: AcquisitionInfo | null | undefined): string {
    return acquisitionLabel(acq);
  }

  acqClass(acq: AcquisitionInfo | null | undefined): string {
    return acquisitionBadgeClass(acq);
  }

  methodLabel(method: string): string {
    const labels: Record<string, string> = {
      cash: 'Cash',
      transfer: 'Bank transfer',
      pos: 'POS',
      online: 'Online (Paystack)',
      other: 'Other',
    };
    return labels[method] || method;
  }

  shortJson(value: unknown): string {
    try {
      return JSON.stringify(value || {}).slice(0, 120);
    } catch {
      return '';
    }
  }

  /** Format a stored 0-100 rate (e.g. 62.5 → "62.5%"), or — when unknown. */
  rateText(rate: number | null | undefined): string {
    if (rate === null || rate === undefined || !Number.isFinite(Number(rate))) return '—';
    return `${Number(rate).toFixed(1).replace(/\.0$/, '')}%`;
  }

  /** Visit → signup conversion rate (attributed signups ÷ attributed visits). */
  convRate(visits: number, signups: number): string {
    const v = Number(visits) || 0;
    const s = Number(signups) || 0;
    if (v <= 0) return '—';
    return `${((s / v) * 100).toFixed(1)}%`;
  }

  /** Flatten the circuit breaker map into template-friendly rows (Paystack / SMS / SMTP). */
  breakers(map: Record<string, BreakerView | null> | null | undefined): { name: string; label: string; status: string; failures: number; lastError: string }[] {
    const labels: Record<string, string> = { paystack: 'Paystack', sms: 'SMS', smtp: 'Email (SMTP)' };
    if (!map) return [];
    return ['paystack', 'sms', 'smtp']
      .map((name) => {
        const b = map[name];
        if (!b) return null;
        return { name, label: labels[name] || name, status: b.status, failures: b.failures || 0, lastError: b.lastError || '' };
      })
      .filter((b): b is { name: string; label: string; status: string; failures: number; lastError: string } => !!b);
  }

  breakerClass(status: string): string {
    if (status === 'closed') return 'badge badge-green';
    if (status === 'half-open') return 'badge badge-amber';
    return 'badge badge-red';
  }
}
