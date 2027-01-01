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
import { AcquisitionInfo, AdminTeamStaff, AdminUserDetail, AdminUserEntitlements, PlanId, PlanPeriod } from '../../core/models';

interface OverrideForm {
  monthlyEnabled: boolean;
  monthlyUnlimited: boolean;
  monthlyValue: number | null;
  reminderSms: string;
  onlineFeeBps: string;
  expiresAt: string;
  note: string;
  featureChoices: Record<string, 'default' | 'allow' | 'block'>;
}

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
          <h1>
            {{ u.fullName }}
            @if (u.deletedAt) { <span class="badge badge-red">deleted</span> }
            @if (u.accountStatus === 'suspended') { <span class="badge badge-amber">suspended</span> }
            @if (u.role === 'admin') { <span class="badge badge-blue">Admin</span> }
            @if (u.hasOverrides) { <span class="badge badge-purple">overrides</span> }
          </h1>
          <p class="sub">Account details, plan, security, business, Team &amp; locations, payments and activity.</p>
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
            @if (u.emailVerified) { <span class="badge badge-green">Email verified</span> } @else { <span class="badge badge-grey">Email unverified</span> }
            @if (!u.phoneVerified) { <span class="badge badge-grey">Phone unverified</span> }
          </div>
        </div>
      </div>

      <div class="stat-grid">
        <div class="stat"><div class="label">Invoices</div><div class="value">{{ u.invoiceCount ?? 0 }}</div><div class="sub">non-draft, not deleted</div></div>
        <div class="stat"><div class="label">Billed</div><div class="value">{{ money(u.billedMinor, d.business?.currencyCode) }}</div><div class="sub">all-time (account currency)</div></div>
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
              <dt>Live limits</dt><dd>{{ d.entitlements.limits.monthlyInvoices === null ? 'Unlimited invoices' : d.entitlements.limits.monthlyInvoices + ' invoices / month' }} · {{ d.entitlements.limits.reminderSmsPerMonth }} reminder SMS / month</dd>
              <dt>User ID</dt><dd class="mono">{{ u.id }}</dd>
            </dl>

            <form class="plan-form" (ngSubmit)="applyPlan()">
              <div class="field">
                <label for="plan-select">Set plan</label>
                <select id="plan-select" class="select" name="plan" [ngModel]="plan()" (ngModelChange)="plan.set($event)">
                  <option value="free">Free</option>
                  <option value="starter">Starter ({{ money(planPrice('starter'), 'NGN') }}/mo)</option>
                  <option value="pro">Pro ({{ money(planPrice('pro'), 'NGN') }}/mo)</option>
                  <option value="business">Business ({{ money(planPrice('business'), 'NGN') }}/mo)</option>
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
                <input id="days-input" class="input" name="days" type="number" min="1" max="3650" placeholder="30 / 365" [ngModel]="days()" (ngModelChange)="days.set($event)" [disabled]="plan() === 'free'" />
              </div>
              <div class="field">
                <label for="note-input">Note for audit log</label>
                <input id="note-input" class="input" name="note" type="text" maxlength="200" placeholder="e.g. paid by bank transfer" [ngModel]="note()" (ngModelChange)="note.set($event)" />
              </div>
              <button class="btn btn-primary" id="plan-submit" type="submit" [disabled]="saving()">{{ saving() ? 'Applying…' : 'Apply plan' }}</button>
            </form>
            <p class="hint" style="margin-top: 10px">
              Paid plans extend from the later of now, the current renewal date, or the trial end. Choosing Free ends paid access immediately (data is kept).
            </p>
          </div>

          <!-- Overrides & entitlements -->
          <div class="card">
            <h2>
              Per-account overrides
              @if (d.overrides && (d.overrides.features || d.overrides.monthlyInvoiceLimit !== undefined || d.overrides.reminderSmsPerMonth !== undefined)) {
                <span class="badge badge-purple">active</span>
              }
            </h2>
            <p class="section-sub">Support overrides applied on top of the plan — ideal for grace periods, goodwill quotas or custom limits. Expiry is optional.</p>
            <div class="form-grid-3">
              <div class="field">
                <label>Monthly invoice limit override</label>
                <label class="checkbox-row"><input type="checkbox" name="ovMonthlyEnabled" [(ngModel)]="overrideForm.monthlyEnabled" /><span>Override plan limit</span></label>
                <div class="table-actions">
                  <input class="input" style="max-width: 110px; min-height: 34px" type="number" min="0" name="ovMonthlyValue" [disabled]="!overrideForm.monthlyEnabled || overrideForm.monthlyUnlimited" [(ngModel)]="overrideForm.monthlyValue" placeholder="e.g. 25" aria-label="Monthly invoice limit override" />
                  <label class="checkbox-row"><input type="checkbox" name="ovMonthlyUnlimited" [disabled]="!overrideForm.monthlyEnabled" [(ngModel)]="overrideForm.monthlyUnlimited" /><span>Unlimited</span></label>
                </div>
              </div>
              <div class="field">
                <label for="ov-sms">Reminder SMS / month override</label>
                <input id="ov-sms" class="input" type="number" min="0" name="ovReminderSms" placeholder="Blank = plan default" [(ngModel)]="overrideForm.reminderSms" />
              </div>
              <div class="field">
                <label for="ov-fee">Online fee override (bps)</label>
                <input id="ov-fee" class="input" type="number" min="0" name="ovFeeBps" placeholder="Blank = plan default · 55 = 0.55%" [(ngModel)]="overrideForm.onlineFeeBps" />
              </div>
              <div class="field">
                <label for="ov-expiry">Expires on (optional)</label>
                <input id="ov-expiry" class="input" type="date" name="ovExpiresAt" [(ngModel)]="overrideForm.expiresAt" />
              </div>
              <div class="field">
                <label for="ov-note">Note</label>
                <input id="ov-note" class="input" name="ovNote" maxlength="300" placeholder="e.g. goodwill credit for downtime" [(ngModel)]="overrideForm.note" />
              </div>
            </div>
            <h3 class="sub-h">Feature overrides</h3>
            <div class="form-grid-3">
              @for (f of featureKeys; track f.key) {
                <div class="field">
                  <label [for]="'ov-' + f.key">{{ f.label }} <span class="muted">· plan: {{ featureValue(d.entitlements, f.key) }}</span></label>
                  <select [id]="'ov-' + f.key" class="select" style="min-height: 34px" [name]="'ov-' + f.key" [(ngModel)]="overrideForm.featureChoices[f.key]">
                    <option value="default">Use plan default</option>
                    <option value="allow">Allow (force on)</option>
                    <option value="block">Block (force off)</option>
                  </select>
                </div>
              }
            </div>
            <div class="table-actions" style="margin-top: 12px; justify-content: flex-end">
              @if (d.overrides) {
                <button class="btn btn-sm btn-danger" type="button" [disabled]="saving()" (click)="clearOverrides()">Clear overrides</button>
              }
              <button class="btn btn-primary btn-sm" type="button" [disabled]="saving()" (click)="saveOverrides()">{{ saving() ? 'Saving…' : 'Save overrides' }}</button>
            </div>
            @if (d.overrides && d.overrides.note) {
              <p class="hint" style="margin-top: 8px">Current note: “{{ d.overrides.note }}” @if (d.overrides.setByName) { · set by {{ d.overrides.setByName }} }</p>
            }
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
              <div class="kv-item"><div class="k">Staff logins</div><div class="v">{{ d.team.usage.staff }} <span class="muted small">/ {{ d.team.limits.staff }} seats</span></div></div>
              <div class="kv-item"><div class="k">Locations</div><div class="v">{{ d.team.usage.locations }} <span class="muted small">/ {{ d.team.limits.locations }} allowed</span></div></div>
              <div class="kv-item"><div class="k">Active staff</div><div class="v">{{ activeStaff(d.team.staff) }} <span class="muted small">of {{ d.team.usage.staff }}</span></div></div>
            </div>
            @if (d.team.locations.length || d.team.staff.length) {
              @if (d.team.locations.length) {
                <h3 class="sub-h">Locations <span class="muted small">· {{ d.team.locations.length }} of {{ d.team.limits.locations }}</span></h3>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Branch</th><th>Address</th><th>Phone</th></tr></thead>
                    <tbody>
                      @for (loc of d.team.locations; track loc.id) {
                        <tr><td>{{ loc.name || '—' }}</td><td>{{ loc.address || '—' }}</td><td class="mono">{{ loc.phone || '—' }}</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
              @if (d.team.staff.length) {
                <h3 class="sub-h">Staff logins <span class="muted small">· {{ d.team.staff.length }} of {{ d.team.limits.staff }}</span></h3>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>Staff</th><th>Role</th><th>Locations</th><th>Status</th><th>Last login</th></tr></thead>
                    <tbody>
                      @for (s of d.team.staff; track s.id) {
                        <tr>
                          <td>
                            {{ s.fullName || '—' }}
                            @if (s.emailAutoGenerated) { <span class="badge badge-blue">auto login</span> }
                            <div class="muted small">{{ s.email || '—' }}@if (s.phone) { · {{ s.phone }} }</div>
                          </td>
                          <td>{{ roleText(s.role) }}</td>
                          <td>{{ s.locationNames.length ? s.locationNames.join(', ') : '—' }}</td>
                          <td>
                            <span [class]="s.status === 'disabled' ? 'badge badge-red' : 'badge badge-green'">{{ s.status === 'disabled' ? 'Disabled' : 'Active' }}</span>
                            @if (s.mustChangePassword) { <div class="muted small">Temp password</div> }
                          </td>
                          <td class="small">{{ s.lastLoginAt ? date(s.lastLoginAt, true) : 'Never' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
              <p class="hint" style="margin: 10px 0 0">
                Included on Business or during the active {{ d.team.isTrial ? 'trial' : '14-day Pro trial' }} (up to {{ d.team.limits.staff }} staff logins and {{ d.team.limits.locations }} locations). Staff inherit the owner’s plan.
              </p>
            } @else {
              <p class="muted" style="margin: 0">This business hasn’t added any locations or staff logins yet. Team &amp; locations unlocks on the Business plan or during the active trial.</p>
            }
          </div>

          <!-- Recent invoices -->
          <div class="card">
            <h2>Recent invoices</h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Number</th><th>Customer</th><th>Branch / Issued by</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th><th class="num">Issued</th></tr>
                </thead>
                <tbody>
                  @for (i of d.recentInvoices; track i.id) {
                    <tr>
                      <td class="mono" style="white-space: nowrap">
                        <a [routerLink]="['/invoices', i.id]">{{ i.documentType === 'RECEIPT' ? i.receiptNumber || i.invoiceNumber : i.invoiceNumber }}</a>
                      </td>
                      <td>{{ i.customerName || '—' }}</td>
                      <td>
                        {{ i.locationName || '—' }}
                        @if (i.issuedBy) { <div class="muted small">{{ i.issuedBy.fullName }} · {{ roleText(i.issuedBy.role) }}</div> }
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
                        <td><span [class]="r.status === 'sent' ? 'badge badge-green' : r.status === 'failed' ? 'badge badge-red' : 'badge badge-grey'">{{ r.status }}</span></td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          }
        </div>

        <div>
          <!-- Account & security -->
          <div class="card">
            <h2>
              Account &amp; security
              @if (u.deletedAt) { <span class="badge badge-red">deleted</span> }
              @if (u.accountStatus === 'suspended') { <span class="badge badge-amber">suspended</span> }
            </h2>
            <dl class="detail-list">
              <dt>Account status</dt><dd>{{ u.accountStatus || 'active' }}@if (u.suspendedReason) { · {{ u.suspendedReason }} }</dd>
              <dt>Email</dt><dd>{{ u.email || '—' }} · {{ u.emailVerified ? 'verified' : 'unverified' }}@if (u.emailAutoGenerated) { · auto-generated login }</dd>
              <dt>Phone</dt><dd>{{ u.phone || '—' }} · {{ u.phoneVerified ? 'verified' : 'unverified' }}</dd>
              <dt>Last login</dt><dd>{{ u.lastLoginAt ? date(u.lastLoginAt, true) : '—' }}</dd>
              <dt>Password reset required</dt><dd>{{ u.mustChangePassword ? 'Yes — next login must change password' : 'No' }}</dd>
              @if (u.deletedAt) { <dt>Deleted at</dt><dd>{{ date(u.deletedAt, true) }}</dd> }
            </dl>
            @if (!u.deletedAt) {
              <div class="table-actions" style="margin-top: 12px">
                @if (!u.emailVerified && u.email) {
                  <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="verifyContact('email')">Verify email</button>
                }
                @if (!u.phoneVerified) {
                  <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="verifyContact('phone')">Verify phone</button>
                }
                <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="revokeSessions()">Revoke sessions</button>
                <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="forcePasswordReset()">Force password reset</button>
                <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="exportData()">Export data</button>
                @if (u.accountStatus === 'suspended') {
                  <button class="btn btn-sm btn-primary" type="button" [disabled]="busy()" (click)="reactivateUser()">Reactivate account</button>
                } @else {
                  <button class="btn btn-sm btn-danger" type="button" [disabled]="busy()" (click)="suspendUser()">Suspend account</button>
                }
                <button class="btn btn-sm btn-danger" type="button" [disabled]="busy()" (click)="deleteAccount()">Delete &amp; anonymize</button>
              </div>
              <p class="hint" style="margin-top: 8px">
                Suspending blocks sign-in, active sessions and staff logins immediately. Deleting anonymizes the account, revokes sessions, removes staff logins and hides receipts while keeping financial records and audit history.
              </p>
            } @else {
              <p class="hint" style="margin-top: 8px">This account is soft-deleted and anonymized. Financial records and audit logs are retained.</p>
            }
          </div>

          <!-- Buyer wallet support -->
          <div class="card">
            <h2>Buyer wallet <span class="count">· My receipts</span></h2>
            <dl class="detail-list">
              <dt>Wallet feature</dt><dd><span [class]="d.buyer.walletEnabled ? 'badge badge-green' : 'badge badge-red'">{{ d.buyer.walletEnabled ? 'Enabled' : 'Disabled globally' }}</span></dd>
              <dt>Verified contacts</dt><dd>Email {{ d.buyer.emailVerified ? 'verified' : 'not verified' }} · Phone {{ d.buyer.phoneVerified ? 'verified' : 'not verified' }}</dd>
              <dt>Saved receipts</dt><dd>{{ d.buyer.savedReceipts }} manually saved</dd>
              <dt>Auto-matched</dt><dd>{{ d.buyer.phoneMatchedReceipts }} by phone · {{ d.buyer.emailMatchedReceipts }} by verified email</dd>
            </dl>
            <p class="hint" style="margin-top: 8px">Counts are receipts from other sellers matched or saved into this user’s wallet. Contact verification is managed from Account &amp; security above.</p>
          </div>

          <!-- Attribution -->
          <div class="card">
            <h2>Signed up via</h2>
            @if (u.acquisition; as acq) {
              <dl class="detail-list">
                <dt>Source</dt><dd>{{ acqLabel(acq) }}</dd>
                <dt>Ref</dt><dd class="mono">{{ acq.ref || '—' }}</dd>
                @if (acq.kind === 'receipt') {
                  <dt>Referring business</dt><dd>{{ acq.referrerBusinessName || '—' }}</dd>
                  <dt>Receipt slug</dt><dd class="mono">{{ acq.referrerSlug || '—' }}</dd>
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

          <!-- Business profile & moderation -->
          <div class="card">
            <h2>
              Business profile
              @if (d.business?.verified) { <span class="badge badge-green">Verified</span> }
              @if (d.business?.onlinePaymentsEnabled === false) { <span class="badge badge-grey">Online payments off</span> }
            </h2>
            @if (d.business; as biz) {
              <dl class="detail-list">
                <dt>Business name</dt><dd>{{ biz.businessName || '—' }}</dd>
                <dt>Tagline</dt><dd>{{ biz.tagline || '—' }}</dd>
                <dt>Address</dt><dd>{{ biz.address || '—' }}</dd>
                <dt>Phones</dt><dd>{{ biz.phones.length ? biz.phones.join(', ') : '—' }}</dd>
                <dt>Email</dt><dd>{{ biz.email || '—' }}</dd>
                <dt>RC number</dt><dd>{{ biz.rcNumber || '—' }}</dd>
                <dt>Currency</dt><dd>{{ biz.currencyCode || 'NGN' }}</dd>
                <dt>Receipt design</dt><dd>{{ biz.templateConfig?.layoutStyle || '—' }} · header {{ biz.templateConfig?.headerAlignment || '—' }} · accent {{ biz.templateConfig?.primaryColor || '—' }}</dd>
                <dt>Footer note</dt><dd>{{ biz.templateConfig?.footerNote || '—' }}</dd>
                <dt>Bank details</dt>
                <dd>
                  @if (biz.templateConfig?.bankDetails?.hasAccountNumber) {
                    {{ biz.templateConfig?.bankDetails?.bankName || '—' }} · {{ biz.templateConfig?.bankDetails?.accountName || '—' }} · ••••{{ biz.templateConfig?.bankDetails?.accountNumberLast4 }}
                  } @else { — }
                </dd>
                <dt>Digital signature</dt>
                <dd>
                  {{ biz.signatureConfig?.enabled === false ? 'Typed signature OFF' : 'Typed signature ON' }} · {{ biz.signatureConfig?.displayName || '—' }} ({{ biz.signatureConfig?.style || 'classic' }})
                </dd>
                <dt>Auto reminders</dt><dd>{{ biz.automatedReminders ? 'On' : 'Off' }}</dd>
                <dt>Online payments</dt><dd>{{ biz.onlinePaymentsEnabled === false ? 'Off' : 'On' }}</dd>
                <dt>Saved items / customers</dt><dd>{{ biz.savedItemsCount ?? 0 }} items · {{ biz.savedCustomersCount ?? 0 }} customers</dd>
                <dt>Verification</dt><dd>{{ biz.verified ? 'Verified ' + date(biz.verifiedAt) : 'Not verified' }}@if (biz.verificationNote) { · {{ biz.verificationNote }} }</dd>
                <dt>Profile created</dt><dd>{{ date(biz.createdAt) }}</dd>
              </dl>

              @if (biz.logoUrl || biz.stampOrSignatureUrl) {
                <div class="branding-previews">
                  @if (biz.logoUrl) {
                    <div>
                      <span class="muted small">Logo</span>
                      <img [src]="biz.logoUrl" alt="Business logo" />
                      <button class="btn btn-sm btn-danger" type="button" [disabled]="busy()" (click)="removeMedia('logo')">Remove logo</button>
                    </div>
                  }
                  @if (biz.stampOrSignatureUrl) {
                    <div>
                      <span class="muted small">Stamp / signature image</span>
                      <img [src]="biz.stampOrSignatureUrl" alt="Business stamp or signature" />
                      <button class="btn btn-sm btn-danger" type="button" [disabled]="busy()" (click)="removeMedia('stamp')">Remove stamp</button>
                    </div>
                  }
                </div>
              }

              <div class="table-actions" style="margin-top: 12px">
                @if (biz.verified) {
                  <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="setVerified(false)">Unverify business</button>
                } @else {
                  <button class="btn btn-sm btn-primary" type="button" [disabled]="busy()" (click)="setVerified(true)">Verify business</button>
                }
                <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="toggleFlag('onlinePaymentsEnabled', biz.onlinePaymentsEnabled !== false)">
                  {{ biz.onlinePaymentsEnabled === false ? 'Enable online payments' : 'Disable online payments' }}
                </button>
                <button class="btn btn-sm" type="button" [disabled]="busy()" (click)="toggleFlag('automatedReminders', biz.automatedReminders)">
                  {{ biz.automatedReminders ? 'Disable auto reminders' : 'Enable auto reminders' }}
                </button>
              </div>
              <p class="hint" style="margin-top: 8px">Moderation actions apply to the live business profile and are recorded in the admin audit trail.</p>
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

  readonly featureKeys = [
    { key: 'customBranding', label: 'Custom branding' },
    { key: 'smsSharing', label: 'SMS sharing' },
    { key: 'automatedReminders', label: 'Automated reminders' },
    { key: 'hideFooter', label: 'Hide footer' },
    { key: 'csvExport', label: 'CSV export' },
    { key: 'prioritySupport', label: 'Priority support' },
    { key: 'premiumTemplates', label: 'Pro designs' },
    { key: 'businessTemplates', label: 'Business designs' },
    { key: 'teamManagement', label: 'Team & locations' },
    { key: 'onlinePayments', label: 'Online payments' },
  ];

  readonly detail = signal<AdminUserDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly saving = signal(false);
  readonly busy = signal(false);

  // Plan form
  readonly plan = signal<PlanId>('free');
  readonly period = signal<PlanPeriod>('monthly');
  readonly days = signal('');
  readonly note = signal('');

  overrideForm: OverrideForm = this.emptyOverrideForm();

  private userId = '';

  ngOnInit(): void {
    this.userId = this.route.snapshot.paramMap.get('id') || '';
    this.reload();
  }

  private emptyOverrideForm(): OverrideForm {
    return {
      monthlyEnabled: false,
      monthlyUnlimited: false,
      monthlyValue: null,
      reminderSms: '',
      onlineFeeBps: '',
      expiresAt: '',
      note: '',
      featureChoices: {},
    };
  }

  private syncOverrideForm(d: AdminUserDetail): void {
    const ov = d.overrides;
    const form = this.emptyOverrideForm();
    if (ov) {
      if (ov.monthlyInvoiceLimit !== undefined) {
        form.monthlyEnabled = true;
        if (ov.monthlyInvoiceLimit === null) form.monthlyUnlimited = true;
        else form.monthlyValue = Number(ov.monthlyInvoiceLimit);
      }
      if (ov.reminderSmsPerMonth !== undefined) form.reminderSms = String(ov.reminderSmsPerMonth);
      if (ov.features && typeof ov.features['onlineFeeBps'] === 'number') form.onlineFeeBps = String(ov.features['onlineFeeBps']);
      form.expiresAt = this.toDateInput(ov.expiresAt);
      form.note = ov.note || '';
      for (const f of this.featureKeys) {
        const value = ov.features ? ov.features[f.key] : undefined;
        form.featureChoices[f.key] = value === true ? 'allow' : value === false ? 'block' : 'default';
      }
    }
    this.overrideForm = form;
  }

  reload(): void {
    if (!this.userId) return;
    this.loading.set(true);
    this.error.set('');
    this.api.user(this.userId).subscribe({
      next: (d) => {
        this.syncOverrideForm(d);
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
      const daysText = String(this.days() || '').trim();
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

  saveOverrides(): void {
    if (this.saving()) return;
    const f = this.overrideForm;
    const body: Record<string, unknown> = {};
    const features: Record<string, boolean | number | undefined> = {};
    for (const fk of this.featureKeys) {
      const choice = f.featureChoices[fk.key] || 'default';
      if (choice === 'allow') features[fk.key] = true;
      else if (choice === 'block') features[fk.key] = false;
    }
    if (String(f.onlineFeeBps ?? '').trim() !== '') {
      const n = Number(f.onlineFeeBps);
      if (!Number.isFinite(n) || n < 0) {
        this.toast.error('Enter a valid online fee override in basis points.');
        return;
      }
      features['onlineFeeBps'] = n;
    }
    if (Object.keys(features).length) body['features'] = features;
    if (f.monthlyEnabled) {
      if (f.monthlyUnlimited) body['monthlyInvoiceLimit'] = null;
      else {
        const n = Number(f.monthlyValue);
        if (!Number.isInteger(n) || n < 0) {
          this.toast.error('Enter a valid monthly invoice limit (or choose Unlimited).');
          return;
        }
        body['monthlyInvoiceLimit'] = n;
      }
    }
    if (String(f.reminderSms ?? '').trim() !== '') {
      const n = Number(f.reminderSms);
      if (!Number.isInteger(n) || n < 0) {
        this.toast.error('Enter a valid reminder SMS allowance.');
        return;
      }
      body['reminderSmsPerMonth'] = n;
    }
    if (f.expiresAt) body['expiresAt'] = new Date(f.expiresAt).toISOString();
    if (f.note.trim()) body['note'] = f.note.trim();
    if (!body['features'] && !('monthlyInvoiceLimit' in body) && body['reminderSmsPerMonth'] === undefined) {
      this.toast.error('Set at least one feature or limit override.');
      return;
    }
    this.saving.set(true);
    this.api.setUserOverrides(this.userId, body).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('Overrides saved ✓');
        this.reload();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not save overrides.'));
      },
    });
  }

  clearOverrides(): void {
    if (this.saving()) return;
    if (!window.confirm('Remove all plan overrides for this account?')) return;
    this.saving.set(true);
    this.api.clearUserOverrides(this.userId).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success('Overrides cleared ✓');
        this.reload();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not clear overrides.'));
      },
    });
  }

  private runAction(request: import('rxjs').Observable<unknown>, success: string, navigateAfter = false): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(success);
        if (!navigateAfter) this.reload();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.toast.error(apiErrorMessage(err, 'The action could not be completed.'));
      },
    });
  }

  verifyContact(kind: 'email' | 'phone'): void {
    if (!window.confirm(`Mark this ${kind} as verified?`)) return;
    this.runAction(this.api.verifyUserContact(this.userId, kind === 'email' ? { email: true } : { phone: true }), `${kind === 'email' ? 'Email' : 'Phone'} verified ✓`);
  }

  revokeSessions(): void {
    if (!window.confirm('Revoke all active sessions for this owner and their staff?')) return;
    this.runAction(this.api.revokeUserSessions(this.userId, true), 'All sessions revoked ✓');
  }

  forcePasswordReset(): void {
    if (!window.confirm('Require this user to choose a new password on their next login? Existing sessions will be revoked.')) return;
    this.runAction(this.api.forcePasswordReset(this.userId), 'Password reset required ✓');
  }

  exportData(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.exportUserData(this.userId).subscribe({
      next: (blob) => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `receipts-online-user-${this.userId}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        this.toast.success('Account export downloaded ✓');
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not export account data.'));
      },
    });
  }

  suspendUser(): void {
    const reason = window.prompt('Reason for suspending this account (optional):', '');
    if (reason === null) return;
    this.runAction(this.api.suspendUser(this.userId, reason.trim()), 'Account suspended ✓');
  }

  reactivateUser(): void {
    if (!window.confirm('Reactivate this account and allow sign-in again?')) return;
    this.runAction(this.api.reactivateUser(this.userId), 'Account reactivated ✓');
  }

  deleteAccount(): void {
    const note = window.prompt('Type “DELETE” to soft-delete and anonymize this account. Financial records and audit logs will be retained.', '');
    if (note === null) return;
    if (note.trim().toUpperCase() !== 'DELETE') {
      this.toast.error('Type DELETE to confirm.');
      return;
    }
    this.runAction(this.api.deleteUserAccount(this.userId, 'Deleted by admin support'), 'Account deleted and anonymized ✓', true);
  }

  setVerified(verified: boolean): void {
    let note = '';
    if (verified) {
      const entered = window.prompt('Verification note (optional, e.g. RC checked):', '');
      if (entered === null) return;
      note = entered.trim();
    } else if (!window.confirm('Remove the verified badge from this business?')) {
      return;
    }
    this.runAction(
      this.api.updateBusinessFlags(this.userId, { verified, ...(note ? { verificationNote: note } : {}) }),
      verified ? 'Business verified ✓' : 'Business unverified ✓'
    );
  }

  toggleFlag(flag: 'onlinePaymentsEnabled' | 'automatedReminders', current: boolean): void {
    const next = !current;
    const label = flag === 'onlinePaymentsEnabled' ? 'online payments' : 'automated reminders';
    if (!window.confirm(`${next ? 'Enable' : 'Disable'} ${label} for this business?`)) return;
    this.runAction(this.api.updateBusinessFlags(this.userId, { [flag]: next }), `${label} ${next ? 'enabled' : 'disabled'} ✓`);
  }

  removeMedia(kind: 'logo' | 'stamp'): void {
    if (!window.confirm(`Remove the ${kind === 'logo' ? 'logo' : 'stamp/signature image'} from this business and its invoices?`)) return;
    this.runAction(this.api.removeBusinessMedia(this.userId, kind), `${kind === 'logo' ? 'Logo' : 'Stamp'} removed ✓`);
  }

  private toDateInput(value: string | null | undefined): string {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }

  featureValue(ent: AdminUserEntitlements | undefined, key: string): string {
    const v = ent && ent.features ? ent.features[key] : undefined;
    if (typeof v === 'boolean') return v ? 'on' : 'off';
    if (typeof v === 'number') return String(v);
    return '—';
  }

  planPrice(tier: PlanId): number {
    // Display prices from the published in-memory config are loaded with /admin/me; fall back to current defaults.
    const fallback: Record<string, number> = { free: 0, starter: 1000, pro: 2500, business: 7500 };
    const defs = (this.detail()?.entitlements as unknown as { plans?: Record<string, { monthlyPriceNgn?: number }> })?.plans;
    const fromServer = defs && defs[tier] && typeof defs[tier].monthlyPriceNgn === 'number' ? defs[tier].monthlyPriceNgn : null;
    return (fromServer !== null ? fromServer : fallback[tier] || 0) * 100;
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
