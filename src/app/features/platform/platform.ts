import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage, formatDate, planLabel } from '../../core/format.utils';
import { AdminPlatformConfig, AdminPlatformConfigResponse, AdminPlatformRevision, PlanId } from '../../core/models';

type PlatformTab = 'plans' | 'templates' | 'settings' | 'notifications' | 'history';

@Component({
  selector: 'app-admin-platform',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Platform configuration</h1>
        <p class="sub">
          Plans, pricing, receipt designs, trial settings, feature flags, announcements and notification templates.
          @if (config(); as c) {
            · <strong>v{{ c.version }}</strong> published {{ date(c.publishedAt, true) }}
            @if (c.publishedByName) { by {{ c.publishedByName }} }
          }
        </p>
      </div>
      <div class="table-actions">
        <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="load()">{{ loading() ? 'Refreshing…' : 'Reload' }}</button>
        @if (tab() !== 'history') {
          <button class="btn btn-primary" type="button" [disabled]="saving() || !config()" (click)="publish()">
            {{ saving() ? 'Publishing…' : 'Publish changes' }}
          </button>
        }
      </div>
    </div>

    @if (loading() && !config()) {
      <div class="card"><div class="boot">Loading platform configuration…</div></div>
    }
    @if (error()) {
      <div class="card">
        <div class="error-box" role="alert">{{ error() }}</div>
        <button class="btn" type="button" (click)="load()">Retry</button>
      </div>
    }

    @if (config(); as c) {
      <div class="pill-tabs" role="tablist" aria-label="Platform configuration sections">
        <button type="button" class="btn btn-sm" [class.active]="tab() === 'plans'" (click)="tab.set('plans')">Plans &amp; pricing</button>
        <button type="button" class="btn btn-sm" [class.active]="tab() === 'templates'" (click)="tab.set('templates')">Receipt designs</button>
        <button type="button" class="btn btn-sm" [class.active]="tab() === 'settings'" (click)="tab.set('settings')">Trial, flags &amp; announcements</button>
        <button type="button" class="btn btn-sm" [class.active]="tab() === 'notifications'" (click)="tab.set('notifications')">Notification templates</button>
        <button type="button" class="btn btn-sm" [class.active]="tab() === 'history'" (click)="tab.set('history')">Version history</button>
      </div>

      @if (tab() === 'plans') {
        <div class="card">
          <h2>Publish note</h2>
          <div class="field" style="max-width: 640px">
            <label for="plans-note">Describe this change (shown in version history &amp; audit)</label>
            <input id="plans-note" class="input" name="note" maxlength="300" placeholder="e.g. Q1 pricing review" [ngModel]="note()" (ngModelChange)="note.set($event)" />
          </div>
        </div>
        <div class="form-grid-2" style="align-items: start">
          @for (p of planIds; track p) {
            <div class="card">
              <h2>
                {{ planName(p) }} <span class="badge" [class]="p === 'business' ? 'badge badge-purple' : p === 'pro' ? 'badge badge-green' : p === 'starter' ? 'badge badge-blue' : 'badge badge-grey'">{{ p }}</span>
              </h2>
              <div class="form-grid-2">
                <div class="field">
                  <label [for]="'plan-name-' + p">Display name</label>
                  <input [id]="'plan-name-' + p" class="input" [name]="'name-' + p" maxlength="60" [(ngModel)]="c.plans[p].name" />
                </div>
                <div class="field">
                  <label [for]="'plan-tag-' + p">Tagline</label>
                  <input [id]="'plan-tag-' + p" class="input" [name]="'tag-' + p" maxlength="160" [(ngModel)]="c.plans[p].tagline" />
                </div>
                <div class="field">
                  <label [for]="'plan-monthly-' + p">Monthly price (₦)</label>
                  <input [id]="'plan-monthly-' + p" class="input" type="number" min="0" [name]="'monthly-' + p" [disabled]="p === 'free'" [(ngModel)]="c.plans[p].monthlyPriceNgn" />
                </div>
                <div class="field">
                  <label [for]="'plan-annual-' + p">Annual price (₦)</label>
                  <input [id]="'plan-annual-' + p" class="input" type="number" min="0" [name]="'annual-' + p" [disabled]="p === 'free'" [(ngModel)]="c.plans[p].annualPriceNgn" />
                </div>
                <div class="field">
                  <label [for]="'plan-limit-' + p">Monthly invoice limit <span class="muted">(blank = unlimited)</span></label>
                  <input [id]="'plan-limit-' + p" class="input" type="number" min="1" [name]="'limit-' + p" [ngModel]="c.plans[p].monthlyInvoiceLimit" (ngModelChange)="setInvoiceLimit(p, $event)" />
                </div>
                <div class="field">
                  <label [for]="'plan-sms-' + p">Reminder SMS / month</label>
                  <input [id]="'plan-sms-' + p" class="input" type="number" min="0" [name]="'sms-' + p" [(ngModel)]="c.plans[p].entitlements.reminderSmsPerMonth" />
                </div>
                <div class="field">
                  <label [for]="'plan-fee-' + p">Online fee (bps · 55 = 0.55%)</label>
                  <input [id]="'plan-fee-' + p" class="input" type="number" min="0" max="10000" [name]="'fee-' + p" [(ngModel)]="c.plans[p].entitlements.onlineFeeBps" />
                </div>
              </div>

              <div class="field" style="margin-top: 12px">
                <label [for]="'plan-features-' + p">Feature bullets <span class="muted">(one per line — shown on pricing/upgrade pages)</span></label>
                <textarea [id]="'plan-features-' + p" class="input" rows="5" [name]="'features-' + p" [ngModel]="featuresText()[p] || ''" (ngModelChange)="setFeaturesText(p, $event)"></textarea>
              </div>

              <h3 class="sub-h">Entitlements &amp; feature gates</h3>
              <div class="form-grid-2">
                @for (f of booleanFeatures; track f.key) {
                  <label class="checkbox-row">
                    <input type="checkbox" [name]="f.key + '-' + p" [(ngModel)]="c.plans[p].entitlements[f.key]" />
                    <span>{{ f.label }}</span>
                  </label>
                }
              </div>
            </div>
          }
        </div>
        <div class="card">
          <div class="table-actions" style="justify-content: flex-end">
            <button class="btn btn-primary" type="button" [disabled]="saving()" (click)="publish()">{{ saving() ? 'Publishing…' : 'Publish changes' }}</button>
          </div>
          <p class="hint" style="margin: 8px 0 0">
            Publishing updates <span class="mono">/public/pricing</span>, checkout quotes (new orders), plan entitlements, reminder limits,
            template access and online-payment fees immediately. Existing paid periods keep their remaining time; prices apply to new checkouts.
          </p>
        </div>
      }

      @if (tab() === 'templates') {
        <div class="card">
          <h2>Receipt designs <span class="count">· {{ c.templates.length }} layouts</span></h2>
          <p class="section-sub">
            Enable/disable designs or change the minimum plan required. Disabling a design removes it from new selections and
            makes existing invoices using it fall back to Classic when next edited/finalized (existing PDFs keep their frozen layout).
          </p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Enabled</th>
                  <th>Design</th>
                  <th>Minimum plan</th>
                  <th>Badge</th>
                  <th>Print</th>
                  <th class="num">Order</th>
                </tr>
              </thead>
              <tbody>
                @for (t of c.templates; track t.id) {
                  <tr>
                    <td><input type="checkbox" [name]="'tpl-enabled-' + t.id" [(ngModel)]="t.enabled" [attr.aria-label]="'Enable ' + t.name" /></td>
                    <td>
                      <input class="input" style="min-height: 34px; padding: 5px 8px" [name]="'tpl-name-' + t.id" [(ngModel)]="t.name" />
                      <div class="muted small mono">{{ t.id }}</div>
                    </td>
                    <td>
                      <select class="select" style="min-height: 34px; padding: 5px 8px" [name]="'tpl-plan-' + t.id" [(ngModel)]="t.requiredPlan">
                        <option value="free">Free</option>
                        <option value="starter">Starter</option>
                        <option value="pro">Pro</option>
                        <option value="business">Business</option>
                      </select>
                    </td>
                    <td><input class="input" style="min-height: 34px; padding: 5px 8px; max-width: 110px" [name]="'tpl-badge-' + t.id" [(ngModel)]="t.badge" /></td>
                    <td><span class="badge badge-grey">{{ t.printFamily === 'thermal' ? 'Thermal 80mm' : 'A4' }}</span></td>
                    <td class="num"><input class="input" style="min-height: 34px; padding: 5px 8px; max-width: 74px" type="number" min="0" [name]="'tpl-sort-' + t.id" [(ngModel)]="t.sortOrder" /></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      @if (tab() === 'settings') {
        <div class="card">
          <h2>Trial</h2>
          <div class="form-grid-3">
            <div class="field">
              <label for="trial-days">Trial length (days)</label>
              <input id="trial-days" class="input" type="number" min="1" max="90" name="trialDays" [(ngModel)]="c.settings.trialDays" />
            </div>
            <div class="field">
              <label for="trial-plan">Trial unlocks plan</label>
              <select id="trial-plan" class="select" name="trialPlan" [(ngModel)]="c.settings.trialPlan">
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="business">Business</option>
              </select>
            </div>
            <div class="field">
              <label for="trial-sms">Trial SMS fair use / month</label>
              <input id="trial-sms" class="input" type="number" min="0" name="trialSmsFairUse" [(ngModel)]="c.settings.trialSmsFairUse" />
            </div>
          </div>
          <label class="checkbox-row" style="margin-top: 10px">
            <input type="checkbox" name="trialEnabled" [(ngModel)]="c.settings.trialEnabled" />
            <span>Offer the free trial to new accounts (and keep active trials enabled)</span>
          </label>
          <p class="hint">Turning the trial off stops new trials and ends active trial entitlements immediately; existing paid plans are unaffected.</p>
        </div>

        <div class="card">
          <h2>Feature flags</h2>
          <div class="form-grid-2">
            <label class="checkbox-row"><input type="checkbox" name="flagSignup" [(ngModel)]="c.settings.featureFlags.signupEnabled" /><span>New signups enabled</span></label>
            <label class="checkbox-row"><input type="checkbox" name="flagWallet" [(ngModel)]="c.settings.featureFlags.buyerWalletEnabled" /><span>Buyer wallet (“My receipts”) enabled</span></label>
            <label class="checkbox-row"><input type="checkbox" name="flagOnline" [(ngModel)]="c.settings.featureFlags.onlinePaymentsEnabled" /><span>Online invoice payments enabled</span></label>
            <label class="checkbox-row"><input type="checkbox" name="flagReminders" [(ngModel)]="c.settings.featureFlags.automatedRemindersEnabled" /><span>Automated payment reminders enabled</span></label>
            <label class="checkbox-row"><input type="checkbox" name="flagTeam" [(ngModel)]="c.settings.featureFlags.teamManagementEnabled" /><span>Team &amp; locations enabled</span></label>
          </div>
          <p class="hint">Global kill-switches. Owner-level plan entitlements in the Plans tab still apply.</p>
        </div>

        <div class="card">
          <h2>Announcement banner &amp; support</h2>
          <div class="form-grid-2">
            <div class="field">
              <label for="supportWhatsapp">Support WhatsApp number</label>
              <input id="supportWhatsapp" class="input" name="supportWhatsapp" maxlength="40" placeholder="+234…" [(ngModel)]="c.settings.supportWhatsapp" />
            </div>
            <div class="field">
              <label for="ann-type">Banner style</label>
              <select id="ann-type" class="select" name="annType" [(ngModel)]="c.settings.announcement.type">
                <option value="info">Info (blue)</option>
                <option value="success">Success (green)</option>
                <option value="warning">Warning (amber)</option>
                <option value="danger">Important (red)</option>
              </select>
            </div>
          </div>
          <label class="checkbox-row"><input type="checkbox" name="annEnabled" [(ngModel)]="c.settings.announcement.enabled" /><span>Show announcement banner in the customer app</span></label>
          <div class="field"><label for="ann-message">Announcement message</label><textarea id="ann-message" class="input" rows="2" maxlength="300" name="annMessage" [(ngModel)]="c.settings.announcement.message"></textarea></div>
          <div class="form-grid-2">
            <div class="field"><label for="ann-link-label">Link label (optional)</label><input id="ann-link-label" class="input" name="annLinkLabel" maxlength="60" [(ngModel)]="c.settings.announcement.linkLabel" /></div>
            <div class="field"><label for="ann-link-url">Link URL (optional)</label><input id="ann-link-url" class="input" name="annLinkUrl" maxlength="300" placeholder="/upgrade or https://…" [(ngModel)]="c.settings.announcement.linkUrl" /></div>
          </div>
        </div>

        <div class="card">
          <h2>Maintenance mode</h2>
          <label class="checkbox-row"><input type="checkbox" name="maintenanceEnabled" [(ngModel)]="c.settings.maintenance.enabled" /><span>Enable maintenance mode (pauses owner &amp; customer app APIs)</span></label>
          <div class="field" style="margin-top: 8px"><label for="maint-message">Maintenance message</label><textarea id="maint-message" class="input" rows="2" maxlength="400" name="maintenanceMessage" [(ngModel)]="c.settings.maintenance.message"></textarea></div>
          <p class="hint">Admin console, sign-in, public receipt links and Paystack webhooks stay reachable while maintenance is on.</p>
        </div>
      }

      @if (tab() === 'notifications') {
        <div class="card">
          <h2>Payment reminder templates</h2>
          <p class="section-sub">Tokens: <span class="mono">{{ reminderTokens }}</span></p>
          <div class="field">
            <label for="reminder-subject">Email subject</label>
            <input id="reminder-subject" class="input" name="reminderEmailSubject" maxlength="300" [(ngModel)]="c.settings.notificationTemplates.reminderEmailSubject" />
          </div>
          <div class="field">
            <label for="reminder-body">Email body (plain text; tokens are replaced per invoice)</label>
            <textarea id="reminder-body" class="input" rows="8" name="reminderEmailBody" [(ngModel)]="c.settings.notificationTemplates.reminderEmailBody"></textarea>
          </div>
          <div class="field">
            <label for="reminder-sms">SMS text</label>
            <textarea id="reminder-sms" class="input" rows="3" name="reminderSms" [(ngModel)]="c.settings.notificationTemplates.reminderSms"></textarea>
          </div>
        </div>
        <div class="card">
          <h2>Invoice / receipt email sharing</h2>
          <p class="section-sub">Tokens: <span class="mono">{{ shareTokens }}</span></p>
          <div class="field">
            <label for="share-subject">Email subject</label>
            <input id="share-subject" class="input" name="shareEmailSubject" maxlength="300" [(ngModel)]="c.settings.notificationTemplates.shareEmailSubject" />
          </div>
          <div class="field">
            <label for="share-intro">Opening paragraph</label>
            <textarea id="share-intro" class="input" rows="3" name="shareEmailIntro" [(ngModel)]="c.settings.notificationTemplates.shareEmailIntro"></textarea>
          </div>
        </div>
      }

      @if (tab() === 'history') {
        <div class="card">
          <h2>Published versions</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th class="num">Version</th><th>Published</th><th>By</th><th>Note</th><th></th></tr></thead>
              <tbody>
                @for (r of revisions(); track r.version) {
                  <tr>
                    <td class="mono">v{{ r.version }}</td>
                    <td>{{ date(r.publishedAt, true) }}</td>
                    <td>{{ r.publishedByName || '—' }}</td>
                    <td class="small">{{ r.note || '—' }}</td>
                    <td class="num">
                      @if (r.version !== c.version) {
                        <button class="btn btn-sm" type="button" [disabled]="saving()" (click)="rollback(r)">Rollback</button>
                      } @else {
                        <span class="badge badge-green">Current</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="empty">No published versions yet — defaults are active until the first publish.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <p class="hint" style="margin-top: 10px">Rolling back publishes a new version with the selected version’s plans, templates and settings (history is preserved).</p>
        </div>
      }
    }
  `,
})
export class AdminPlatformPage implements OnInit {
  private api = inject(AdminApiService);
  private toast = inject(ToastService);

  readonly reminderTokens = '{{business}}  {{customer}}  {{number}}  {{balance}}  {{duePart}}  {{dueSuffix}}  {{link}}';
  readonly shareTokens = '{{business}}  {{customer}}  {{docLabel}}  {{number}}';
  readonly planIds: PlanId[] = ['free', 'starter', 'pro', 'business'];
  readonly booleanFeatures: { key: string; label: string }[] = [
    { key: 'customBranding', label: 'Custom branding (logo/stamp)' },
    { key: 'smsSharing', label: 'SMS sharing' },
    { key: 'automatedReminders', label: 'Automated payment reminders' },
    { key: 'hideFooter', label: 'Hide “Powered by” footer' },
    { key: 'csvExport', label: 'CSV export' },
    { key: 'prioritySupport', label: 'Priority support' },
    { key: 'premiumTemplates', label: 'Pro templates (8 designs)' },
    { key: 'businessTemplates', label: 'Business templates (10 designs)' },
    { key: 'teamManagement', label: 'Team & locations (staff + branches)' },
    { key: 'onlinePayments', label: 'Online payments' },
  ];

  readonly tab = signal<PlatformTab>('plans');
  readonly config = signal<AdminPlatformConfig | null>(null);
  readonly revisions = signal<AdminPlatformRevision[]>([]);
  readonly featuresText = signal<Record<string, string>>({});
  readonly note = signal('');
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.platformConfig().subscribe({
      next: (res) => {
        this.apply(res);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load platform configuration.'));
        this.loading.set(false);
      },
    });
  }

  private apply(res: AdminPlatformConfigResponse): void {
    this.config.set(res.config);
    this.revisions.set(res.revisions || []);
    const map: Record<string, string> = {};
    for (const id of this.planIds) {
      map[id] = ((res.config.plans[id] && res.config.plans[id].features) || []).join('\n');
    }
    this.featuresText.set(map);
  }

  planName(id: PlanId): string {
    return planLabel(id);
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }

  setInvoiceLimit(plan: PlanId, value: number | string | null): void {
    const c = this.config();
    if (!c) return;
    if (value === null || value === '' || value === undefined) c.plans[plan].monthlyInvoiceLimit = null;
    else {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 1) c.plans[plan].monthlyInvoiceLimit = Math.round(n);
    }
  }

  setFeaturesText(plan: PlanId, value: string): void {
    this.featuresText.set({ ...this.featuresText(), [plan]: value });
  }

  publish(): void {
    const c = this.config();
    if (!c || this.saving()) return;
    const clone = JSON.parse(JSON.stringify(c)) as AdminPlatformConfig;
    for (const id of this.planIds) {
      clone.plans[id].features = (this.featuresText()[id] || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      if (id === 'free') {
        clone.plans[id].monthlyPriceNgn = 0;
        clone.plans[id].annualPriceNgn = 0;
      }
    }
    this.saving.set(true);
    this.api
      .savePlatformConfig({
        plans: clone.plans,
        templates: clone.templates,
        settings: clone.settings,
        note: this.note().trim(),
      })
      .subscribe({
        next: (res) => {
          this.apply(res);
          this.saving.set(false);
          this.note.set('');
          this.toast.success(`Published platform config v${res.config.version} ✓`);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.toast.error(apiErrorMessage(err, 'Could not publish platform configuration.'));
        },
      });
  }

  rollback(revision: AdminPlatformRevision): void {
    if (this.saving()) return;
    if (typeof window !== 'undefined' && !window.confirm(`Rollback to version ${revision.version}? This publishes a new version with its plans, templates and settings.`)) {
      return;
    }
    this.saving.set(true);
    this.api.rollbackPlatformConfig(revision.version, `Rollback to v${revision.version}`).subscribe({
      next: (res) => {
        this.apply(res);
        this.saving.set(false);
        this.toast.success(`Rolled back to v${revision.version} — published as v${res.config.version} ✓`);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not roll back the configuration.'));
      },
    });
  }
}
