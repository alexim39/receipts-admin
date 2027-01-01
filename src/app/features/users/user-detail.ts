import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import {
  apiErrorMessage,
  formatDate,
  formatMoney,
  planBadgeClass,
  planLabel as planLabelOf,
  statusBadgeClass,
  statusLabel,
  teamRoleLabel,
} from '../../core/format.utils';
import { AcquisitionInfo, AdminTeamStaff, AdminUserDetail, PlanId, PlanPeriod } from '../../core/models';

@Component({
  selector: 'app-admin-user-detail',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="small" style="margin: 0 0 12px"><a routerLink="/users">← All users</a></p>

    @if (loading() && !detail()) {
      <div class="card"><div class="boot">Loading account…</div></div>
    }

    @if (error()) {
      <div class="card">
        <h2>We couldn't load this account</h2>
        <p class="muted">{{ error() }}</p>
        <button class="btn" type="button" (click)="reload()">Retry</button>
      </div>
    }

    @if (detail(); as d) {
      @let u = d.user;

      <div class="topbar">
        <div>
          <h1>{{ u.fullName }}</h1>
          <p class="sub">Account details, plan, payments and activity.</p>
        </div>
        <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="reload()">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
      </div>

      <div class="card">
        <div class="toolbar" style="margin-bottom: 0">
          <div class="grow">
            <div style="font-size: 18px; font-weight: 800">{{ u.fullName }}</div>
            <div class="muted">
              {{ u.phone }}@if (u.email) { · {{ u.email }} } · joined {{ date(u.createdAt) }}
            </div>
          </div>
          <div>
            @if (u.isTrial) {
              <span class="badge badge-amber">Pro trial · ends {{ date(u.trialEndsAt) }}</span>
            } @else {
              <span [class]="planClass(u.effectivePlan)">{{ planLabel(u.effectivePlan) }}</span>
            }
            @if (u.role === 'admin') {
              <span class="badge badge-blue">Admin</span>
            }
          </div>
        </div>
      </div>

      <div class="stat-grid">
        <div class="stat"><div class="label">Invoices</div><div class="value">{{ u.invoiceCount ?? 0 }}</div><div class="sub">non-draft, not deleted</div></div>
        <div class="stat"><div class="label">Billed</div><div class="value">{{ money(u.billedMinor, d.business?.currencyCode) }}</div><div class="sub">all-time</div></div>
        <div class="stat"><div class="label">Collected</div><div class="value">{{ money(u.collectedMinor, d.business?.currencyCode) }}</div><div class="sub">payments recorded</div></div>
        <div class="stat"><div class="label">Outstanding</div><div class="value">{{ money(u.outstandingMinor, d.business?.currencyCode) }}</div><div class="sub">still owed</div></div>
      </div>

      <div class="grid-2">
        <div>
          <!-- Plan & access -->
          <div class="card">
            <h2>Plan &amp; access</h2>
            <dl class="detail-list" style="margin-bottom: 16px">
              <dt>Stored plan</dt><dd>{{ u.plan }} ({{ u.planPeriod || 'monthly' }})</dd>
              <dt>Effective plan</dt><dd>{{ u.planName }}</dd>
              <dt>Paid until</dt><dd>{{ u.planRenewsAt ? date(u.planRenewsAt, true) : '—' }}</dd>
              <dt>Trial</dt>
              <dd>
                @if (u.isTrial) {
                  Active · ends {{ date(u.trialEndsAt, true) }}
                } @else if (u.trialUsedAt) {
                  Used@if (u.trialEndsAt) { · ended {{ date(u.trialEndsAt) }} }
                } @else {
                  Not started
                }
              </dd>
              <dt>User ID</dt><dd class="mono">{{ u.id }}</dd>
            </dl>

            <form class="plan-form" (ngSubmit)="applyPlan()">
              <div class="field">
                <label for="plan-select">Set plan</label>
                <select id="plan-select" class="select" name="plan" [ngModel]="plan()" (ngModelChange)="plan.set($event)">
                  <option value="free">Free</option>
                  <option value="starter">Starter (₦1,000/mo)</option>
                  <option value="pro">Pro (₦2,500/mo)</option>
                  <option value="business">Business (₦7,500/mo)</option>
                </select>
              </div>
              <div class="field">
                <label for="period-select">Period</label>
                <select id="period-select" class="select" name="period" [ngModel]="period()" (ngModelChange)="period.set($event)" [disabled]="plan() === 'free'">
                  <option value="monthly">Monthly (30 days)</option>
                  <option value="annual">Annual (365 days)</option>
                </select>
              </div>
              <div class="field">
                <label for="days-input">Days (optional)</label>
                <input
                  id="days-input"
                  class="input"
                  name="days"
                  type="number"
                  min="1"
                  max="3650"
                  placeholder="30 / 365"
                  [ngModel]="days()"
                  (ngModelChange)="days.set($event)"
                  [disabled]="plan() === 'free'"
                />
              </div>
              <div class="field">
                <label for="note-input">Note for audit log</label>
                <input
                  id="note-input"
                  class="input"
                  name="note"
                  type="text"
                  maxlength="200"
                  placeholder="e.g. paid by bank transfer"
                  [ngModel]="note()"
                  (ngModelChange)="note.set($event)"
                />
              </div>
              <button class="btn btn-primary" id="plan-submit" type="submit" [disabled]="saving()">
                {{ saving() ? 'Applying…' : 'Apply plan' }}
              </button>
            </form>
            <p class="hint" style="margin-top: 10px">
              Paid plans extend from the later of now, the current renewal date, or the trial end. Choosing Free ends paid
              access immediately (data is kept).
            </p>
          </div>

          <!-- Team & locations -->
          <div class="card">
            <h2>
              Team &amp; locations
              @if (d.team.enabled) {
                <span [class]="d.team.isTrial ? 'badge badge-amber' : 'badge badge-purple'" style="margin-left: 6px">
                  {{ d.team.isTrial ? 'Unlocked · Pro trial' : 'Unlocked · Business' }}
                </span>
              } @else {
                <span class="badge badge-grey" style="margin-left: 6px">Locked</span>
              }
            </h2>
            <div class="kv" style="margin-bottom: 10px">
              <div class="kv-item">
                <div class="k">Staff logins</div>
                <div class="v">{{ d.team.usage.staff }} <span class="muted small">/ {{ d.team.limits.staff }} seats</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Locations</div>
                <div class="v">{{ d.team.usage.locations }} <span class="muted small">/ {{ d.team.limits.locations }} allowed</span></div>
              </div>
              <div class="kv-item">
                <div class="k">Active staff</div>
                <div class="v">{{ activeStaff(d.team.staff) }} <span class="muted small">of {{ d.team.usage.staff }}</span></div>
              </div>
            </div>

            @if (d.team.locations.length || d.team.staff.length) {
              @if (d.team.locations.length) {
                <h3 class="sub-h">Locations <span class="muted small">· {{ d.team.locations.length }} of {{ d.team.limits.locations }}</span></h3>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Branch</th><th>Address</th><th>Phone</th></tr></thead>
                    <tbody>
                      @for (loc of d.team.locations; track loc.id) {
                        <tr>
                          <td>{{ loc.name || '—' }}</td>
                          <td>{{ loc.address || '—' }}</td>
                          <td class="mono">{{ loc.phone || '—' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
              @if (d.team.staff.length) {
                <h3 class="sub-h">Staff logins <span class="muted small">· {{ d.team.staff.length }} of {{ d.team.limits.staff }}</span></h3>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr><th>Staff</th><th>Role</th><th>Locations</th><th>Status</th><th>Last login</th></tr>
                    </thead>
                    <tbody>
                      @for (s of d.team.staff; track s.id) {
                        <tr>
                          <td>
                            {{ s.fullName || '—' }}
                            @if (s.emailAutoGenerated) {
                              <span class="badge badge-blue">auto login</span>
                            }
                            <div class="muted small">{{ s.email || '—' }}@if (s.phone) { · {{ s.phone }} }</div>
                          </td>
                          <td>{{ roleText(s.role) }}</td>
                          <td>{{ s.locationNames.length ? s.locationNames.join(', ') : '—' }}</td>
                          <td>
                            <span [class]="s.status === 'disabled' ? 'badge badge-red' : 'badge badge-green'">
                              {{ s.status === 'disabled' ? 'Disabled' : 'Active' }}
                            </span>
                            @if (s.mustChangePassword) {
                              <div class="muted small">Temp password</div>
                            }
                          </td>
                          <td class="small">{{ s.lastLoginAt ? date(s.lastLoginAt, true) : 'Never' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
              <p class="hint" style="margin: 10px 0 0">
                Included on Business or during the active 14-day Pro trial (up to {{ d.team.limits.staff }} staff logins and
                {{ d.team.limits.locations }} locations). Staff inherit the owner’s plan.
              </p>
            } @else {
              <p class="muted" style="margin: 0">
                This business hasn’t added any locations or staff logins yet. Team &amp; locations unlocks on the Business plan
                or during the active 14-day Pro trial.
              </p>
            }
          </div>

          <!-- Recent invoices -->
          <div class="card">
            <h2>Recent invoices</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Number</th>
                    <th>Customer</th>
                    <th>Branch / Issued by</th>
                    <th>Status</th>
                    <th class="num">Total</th>
                    <th class="num">Balance</th>
                    <th class="num">Issued</th>
                  </tr>
                </thead>
                <tbody>
                  @for (i of d.recentInvoices; track i.id) {
                    <tr>
                      <td class="mono" style="white-space: nowrap">{{ i.documentType === 'RECEIPT' ? i.receiptNumber || i.invoiceNumber : i.invoiceNumber }}</td>
                      <td>{{ i.customerName || '—' }}</td>
                      <td>
                        {{ i.locationName || '—' }}
                        @if (i.issuedBy) {
                          <div class="muted small">{{ i.issuedBy.fullName }} · {{ roleText(i.issuedBy.role) }}</div>
                        }
                      </td>
                      <td><span [class]="statusClass(i.status)">{{ statusText(i.status) }}</span></td>
                      <td class="num">{{ money(i.grandTotalMinor, i.currencyCode) }}</td>
                      <td class="num">{{ money(i.balanceDueMinor, i.currencyCode) }}</td>
                      <td class="num">{{ date(i.finalizedAt) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="7" class="empty">No invoices yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- Recent automated reminders -->
          @if (d.reminders.length) {
            <div class="card">
              <h2>Recent automated reminders</h2>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>When</th><th>Kind</th><th>Channel</th><th>Status</th></tr></thead>
                  <tbody>
                    @for (r of d.reminders; track r.id) {
                      <tr>
                        <td>{{ date(r.createdAt, true) }}</td>
                        <td>{{ r.kind }}</td>
                        <td>{{ r.channel }}</td>
                        <td>
                          <span [class]="r.status === 'sent' ? 'badge badge-green' : r.status === 'failed' ? 'badge badge-red' : 'badge badge-grey'">{{ r.status }}</span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </div>

        <div>
          <!-- Attribution -->
          <div class="card">
            <h2>Signed up via</h2>
            @if (u.acquisition; as acq) {
              <dl class="detail-list">
                <dt>Source</dt>
                <dd>{{ acqLabel(acq) }}</dd>
                <dt>Ref</dt>
                <dd class="mono">{{ acq.ref || '—' }}</dd>
                @if (acq.kind === 'receipt') {
                  <dt>Referring business</dt>
                  <dd>{{ acq.referrerBusinessName || '—' }}</dd>
                  <dt>Receipt slug</dt>
                  <dd class="mono">{{ acq.referrerSlug || '—' }}</dd>
                }
                <dt>UTM source</dt><dd>{{ acq.utmSource || '—' }}</dd>
                <dt>UTM medium</dt><dd>{{ acq.utmMedium || '—' }}</dd>
                <dt>UTM campaign</dt><dd>{{ acq.utmCampaign || '—' }}</dd>
                <dt>Landing path</dt><dd class="mono">{{ acq.landingPath || '—' }}</dd>
                <dt>External referrer</dt><dd>{{ acq.externalReferrer || '—' }}</dd>
                <dt>Captured</dt><dd>{{ acq.capturedAt ? date(acq.capturedAt, true) : '—' }}</dd>
              </dl>
            } @else {
              <p class="muted" style="margin: 0">Direct — no referral or campaign data was captured for this signup.</p>
            }
          </div>

          <!-- Business profile -->
          <div class="card">
            <h2>Business profile</h2>
            @if (d.business; as biz) {
              <dl class="detail-list">
                <dt>Business name</dt><dd>{{ biz.businessName || '—' }}</dd>
                <dt>Address</dt><dd>{{ biz.address || '—' }}</dd>
                <dt>Phones</dt><dd>{{ biz.phones.length ? biz.phones.join(', ') : '—' }}</dd>
                <dt>Email</dt><dd>{{ biz.email || '—' }}</dd>
                <dt>RC number</dt><dd>{{ biz.rcNumber || '—' }}</dd>
                <dt>Currency</dt><dd>{{ biz.currencyCode || 'NGN' }}</dd>
                <dt>Custom branding</dt>
                <dd>
                  {{ biz.hasLogo ? 'Logo' : 'No logo' }}@if (biz.hasStamp) { · Stamp/signature }
                </dd>
                <dt>Auto reminders</dt><dd>{{ biz.automatedReminders ? 'On' : 'Off' }}</dd>
                <dt>Profile created</dt><dd>{{ date(biz.createdAt) }}</dd>
              </dl>
            } @else {
              <p class="muted" style="margin: 0">This user has not set up a business profile yet.</p>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminUserDetailPage implements OnInit {
  private api = inject(AdminApiService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  readonly detail = signal<AdminUserDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly saving = signal(false);

  // Plan form
  readonly plan = signal<PlanId>('free');
  readonly period = signal<PlanPeriod>('monthly');
  readonly days = signal('');
  readonly note = signal('');

  private userId = '';

  ngOnInit(): void {
    this.userId = this.route.snapshot.paramMap.get('id') || '';
    this.reload();
  }

  reload(): void {
    if (!this.userId) return;
    this.loading.set(true);
    this.error.set('');
    this.api.user(this.userId).subscribe({
      next: (d) => {
        this.detail.set(d);
        this.plan.set(d.user.plan);
        this.period.set(d.user.planPeriod === 'annual' ? 'annual' : 'monthly');
        this.days.set('');
        this.note.set('');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load this account.'));
        this.loading.set(false);
      },
    });
  }

  applyPlan(): void {
    const d = this.detail();
    if (!d || this.saving()) return;
    const plan = this.plan();
    const body: { plan: PlanId; period?: PlanPeriod; days?: number; note?: string } = { plan, note: this.note().trim() };
    if (plan !== 'free') {
      body.period = this.period();
      const daysText = this.days().trim();
      if (daysText) {
        const daysNum = Number(daysText);
        if (Number.isInteger(daysNum) && daysNum > 0) body.days = daysNum;
      }
    }
    this.saving.set(true);
    this.api.updateUserPlan(d.user.id, body).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.toast.success(`Plan updated to ${res.user.planName ?? res.user.plan} ✓`);
        this.reload();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not update the plan.'));
      },
    });
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency || 'NGN');
  }

  planClass(plan: string | undefined): string {
    return planBadgeClass(plan);
  }

  planLabel(plan: string | undefined): string {
    return planLabelOf(plan);
  }

  statusClass(status: string | undefined): string {
    return statusBadgeClass(status);
  }

  statusText(status: string | undefined): string {
    return statusLabel(status);
  }

  roleText(role: string | null | undefined): string {
    return teamRoleLabel(role);
  }

  activeStaff(staff: AdminTeamStaff[]): number {
    return staff.filter((s) => s.status === 'active').length;
  }

  acqLabel(acq: AcquisitionInfo | null | undefined): string {
    if (!acq) return 'Direct';
    if (acq.kind === 'receipt') return `Receipt referral${acq.referrerBusinessName ? ' · ' + acq.referrerBusinessName : ''}`;
    if (acq.kind === 'campaign' && acq.ref) return `Campaign · ${acq.ref}`;
    if (acq.utmSource) return `UTM · ${acq.utmSource}`;
    if (acq.externalReferrer) return `From ${acq.externalReferrer}`;
    return 'Attributed';
  }
}
