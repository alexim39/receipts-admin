import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage, formatDate } from '../../core/format.utils';
import { AdminReminderRow, AdminSmsUsageRow, BackgroundJobRow, WebhookEventRow } from '../../core/models';

type SystemTab = 'queues' | 'reminders';

@Component({
  selector: 'app-admin-system',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Operations <span class="muted" style="font-weight: 500; font-size: 14px">· webhooks, jobs &amp; reminders</span></h1>
        <p class="sub">Paystack webhook inbox, durable notification/job queue and automated payment reminder delivery · auto-refreshes every 30s.</p>
      </div>
      <button class="btn btn-sm" type="button" (click)="reload()" [disabled]="loadingWebhooks() || loadingJobs() || loadingReminders()">Refresh</button>
    </div>

    <div class="pill-tabs" role="tablist" aria-label="Operations sections">
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'queues'" (click)="switchTab('queues')">Webhooks &amp; jobs</button>
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'reminders'" (click)="switchTab('reminders')">Payment reminders</button>
    </div>

    @if (tab() === 'queues') {
      <!-- Webhooks -->
      <div class="card">
        <div class="toolbar">
          <h2 class="sub-h" style="margin: 0">Paystack webhooks</h2>
          <div class="pill-tabs" style="margin-bottom: 0">
            @for (s of webhookTabs; track s.value) {
              <button type="button" class="btn btn-sm" [class.active]="webhookStatus() === s.value" (click)="setWebhookStatus(s.value)">{{ s.label }}</button>
            }
          </div>
        </div>
        @if (webhookError()) { <div class="error-box" role="alert">{{ webhookError() }}</div> }
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th><th>Event</th><th>Type</th><th>Status</th><th class="num">Attempts</th><th>Last error</th><th>Processed</th><th></th>
              </tr>
            </thead>
            <tbody>
              @if (loadingWebhooks()) {
                <tr><td colspan="8" class="empty">Loading webhooks…</td></tr>
              } @else {
                @for (w of webhooks(); track w.id) {
                  <tr>
                    <td class="num">{{ date(w.createdAt) }}</td>
                    <td class="mono small">{{ w.eventId }}</td>
                    <td class="mono">{{ w.type }}</td>
                    <td><span [class]="webhookBadge(w.status)">{{ w.status }}</span></td>
                    <td class="num">{{ w.attempts }}</td>
                    <td class="small">{{ w.lastError || '—' }}</td>
                    <td class="num">{{ w.processedAt ? date(w.processedAt) : '—' }}</td>
                    <td class="num">
                      @if (w.status !== 'processed') {
                        <button class="btn btn-sm" type="button" [disabled]="busyId() === w.id" (click)="retryWebhook(w)">
                          {{ busyId() === w.id ? 'Retrying…' : 'Retry' }}
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="empty">No webhook events recorded yet.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="pager">
          <span class="pager-info">Page {{ webhookPage() }} of {{ webhookPages() }} · {{ webhookTotal() }} events</span>
          <div>
            <button class="btn btn-sm" type="button" [disabled]="webhookPage() <= 1 || loadingWebhooks()" (click)="loadWebhooks(webhookPage() - 1)">← Previous</button>
            <button class="btn btn-sm" type="button" [disabled]="webhookPage() >= webhookPages() || loadingWebhooks()" (click)="loadWebhooks(webhookPage() + 1)">Next →</button>
          </div>
        </div>
      </div>

      <!-- Jobs -->
      <div class="card">
        <div class="toolbar">
          <h2 class="sub-h" style="margin: 0">Background jobs</h2>
          <div class="pill-tabs" style="margin-bottom: 0">
            @for (s of jobTabs; track s.value) {
              <button type="button" class="btn btn-sm" [class.active]="jobStatus() === s.value" (click)="setJobStatus(s.value)">{{ s.label }}</button>
            }
          </div>
        </div>
        <div class="kv">
          <div class="kv-item"><div class="k">Pending</div><div class="v">{{ jobCounts().pending }}</div></div>
          <div class="kv-item"><div class="k">Processing</div><div class="v">{{ jobCounts().processing }}</div></div>
          <div class="kv-item"><div class="k">Done</div><div class="v">{{ jobCounts().done }}</div></div>
          <div class="kv-item"><div class="k">Failed (dead-letter)</div><div class="v">{{ jobCounts().failed }}</div></div>
        </div>
        @if (jobError()) { <div class="error-box" role="alert">{{ jobError() }}</div> }
        <div class="table-wrap" style="margin-top: 12px">
          <table>
            <thead>
              <tr>
                <th>Created</th><th>Type</th><th>Status</th><th class="num">Attempts</th><th>Tag / invoice</th><th>Next run</th><th>Last error</th><th>Completed</th><th></th>
              </tr>
            </thead>
            <tbody>
              @if (loadingJobs()) {
                <tr><td colspan="9" class="empty">Loading jobs…</td></tr>
              } @else {
                @for (j of jobs(); track j.id) {
                  <tr>
                    <td class="num">{{ date(j.createdAt) }}</td>
                    <td class="mono">{{ j.type }}</td>
                    <td><span [class]="jobBadge(j.status)">{{ j.status }}</span></td>
                    <td class="num">{{ j.attempts }}/{{ j.maxAttempts }}</td>
                    <td class="small">{{ j.tag || '—' }}@if (j.invoiceId) { <div class="muted small mono">{{ j.invoiceId }}</div> }</td>
                    <td class="num">{{ j.status === 'pending' ? date(j.nextRunAt) : '—' }}</td>
                    <td class="small">{{ j.lastError || '—' }}</td>
                    <td class="num">{{ j.completedAt ? date(j.completedAt) : '—' }}</td>
                    <td class="num">
                      @if (j.status !== 'done') {
                        <div class="table-actions" style="justify-content: flex-end">
                          <button class="btn btn-sm" type="button" [disabled]="busyId() === j.id" (click)="retryJob(j)">Retry</button>
                          @if (j.status === 'pending' || j.status === 'processing') {
                            <button class="btn btn-sm btn-danger" type="button" [disabled]="busyId() === j.id" (click)="cancelJob(j)">Cancel</button>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="9" class="empty">No background jobs yet.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="pager">
          <span class="pager-info">Page {{ jobPage() }} of {{ jobPages() }} · {{ jobTotal() }} jobs</span>
          <div>
            <button class="btn btn-sm" type="button" [disabled]="jobPage() <= 1 || loadingJobs()" (click)="loadJobs(jobPage() - 1)">← Previous</button>
            <button class="btn btn-sm" type="button" [disabled]="jobPage() >= jobPages() || loadingJobs()" (click)="loadJobs(jobPage() + 1)">Next →</button>
          </div>
        </div>
      </div>
    } @else {
      <!-- Reminders -->
      <div class="card">
        <div class="toolbar" style="margin-bottom: 6px">
          <h2 class="sub-h" style="margin: 0">Automated payment reminders</h2>
          <button class="btn btn-primary btn-sm" type="button" [disabled]="busyId() === 'sweep'" (click)="runReminders()">
            {{ busyId() === 'sweep' ? 'Running…' : 'Run reminder sweep now' }}
          </button>
        </div>
        <p class="section-sub">The scheduled sweep runs daily at 08:00 WAT. Running it now sends due/overdue reminders to eligible unpaid invoices (idempotent per invoice + kind + channel).</p>
        <div class="kpi-strip">
          <div class="kpi-mini"><div class="k">Sent (filtered)</div><div class="v">{{ reminderCounts().sent }}</div><div class="s">email {{ reminderCounts().email.sent }} · sms {{ reminderCounts().sms.sent }}</div></div>
          <div class="kpi-mini"><div class="k">Failed (filtered)</div><div class="v">{{ reminderCounts().failed }}</div><div class="s">email {{ reminderCounts().email.failed }} · sms {{ reminderCounts().sms.failed }}</div></div>
          <div class="kpi-mini"><div class="k">Pending</div><div class="v">{{ reminderCounts().pending }}</div><div class="s">reserved, awaiting provider</div></div>
          <div class="kpi-mini"><div class="k">SMS used this month</div><div class="v">{{ remindersResponse()?.smsUsage?.totalUsed ?? 0 }}</div><div class="s">{{ remindersResponse()?.smsUsage?.month || '—' }}</div></div>
        </div>
        <form class="toolbar" (ngSubmit)="applyReminderFilter()">
          <input class="input" name="rq" type="search" placeholder="Search owner, invoice, customer…" aria-label="Search reminders" [ngModel]="reminderQ()" (ngModelChange)="reminderQ.set($event)" />
          <select class="select" name="rstatus" aria-label="Filter by delivery status" [ngModel]="reminderStatusInput()" (ngModelChange)="reminderStatusInput.set($event)">
            <option value="">All statuses</option>
            <option value="failed">Failed</option>
            <option value="sent">Sent</option>
            <option value="pending">Pending</option>
          </select>
          <select class="select" name="rchannel" aria-label="Filter by channel" [ngModel]="reminderChannelInput()" (ngModelChange)="reminderChannelInput.set($event)">
            <option value="">All channels</option>
            <option value="email">Email</option>
            <option value="sms">SMS</option>
          </select>
          <select class="select" name="rkind" aria-label="Filter by reminder kind" [ngModel]="reminderKindInput()" (ngModelChange)="reminderKindInput.set($event)">
            <option value="">Due &amp; overdue</option>
            <option value="due">Due soon</option>
            <option value="overdue">Overdue</option>
          </select>
          <button class="btn btn-primary" type="submit">Search</button>
        </form>
        @if (reminderError()) { <div class="error-box" role="alert">{{ reminderError() }}</div> }
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>When</th><th>Owner</th><th>Invoice</th><th>Customer</th><th>Kind</th><th>Channel</th><th>Status</th><th>Provider / error</th><th>Sent</th><th></th></tr>
            </thead>
            <tbody>
              @if (loadingReminders()) {
                <tr><td colspan="10" class="empty">Loading reminders…</td></tr>
              } @else {
                @for (r of reminders(); track r.id) {
                  <tr>
                    <td class="num small">{{ date(r.createdAt) }}</td>
                    <td>
                      @if (r.userId) { <a [routerLink]="['/users', r.userId]">{{ r.ownerName || 'Owner' }}</a> }
                      <div class="muted small">{{ r.ownerEmail || r.ownerPhone || '' }}</div>
                    </td>
                    <td class="mono small">
                      @if (r.invoiceId) { <a [routerLink]="['/invoices', r.invoiceId]">{{ r.invoiceNumber || r.invoiceId }}</a> }
                    </td>
                    <td class="small">{{ r.customerName || '—' }}</td>
                    <td><span class="badge badge-grey">{{ r.kind }}</span></td>
                    <td>{{ r.channel }}</td>
                    <td><span [class]="r.status === 'sent' ? 'badge badge-green' : r.status === 'failed' ? 'badge badge-red' : 'badge badge-grey'">{{ r.status }}</span></td>
                    <td class="small">{{ r.status === 'failed' ? (r.error || '—') : (r.provider || '—') }}</td>
                    <td class="num small">{{ r.sentAt ? date(r.sentAt) : '—' }}</td>
                    <td class="num">
                      @if (r.status === 'failed') {
                        <button class="btn btn-sm" type="button" [disabled]="busyId() === r.id" (click)="retryReminder(r)">
                          {{ busyId() === r.id ? 'Sending…' : 'Retry' }}
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="10" class="empty">No reminders match this filter.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="pager">
          <span class="pager-info">Page {{ reminderPage() }} of {{ reminderPages() }} · {{ reminderTotal() }} reminders</span>
          <div>
            <button class="btn btn-sm" type="button" [disabled]="reminderPage() <= 1 || loadingReminders()" (click)="loadReminders(reminderPage() - 1)">← Previous</button>
            <button class="btn btn-sm" type="button" [disabled]="reminderPage() >= reminderPages() || loadingReminders()" (click)="loadReminders(reminderPage() + 1)">Next →</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Reminder SMS usage <span class="count">· current WAT month</span></h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Owner</th><th>Plan</th><th class="num">Used</th><th class="num">Allowance</th><th>Usage</th></tr></thead>
            <tbody>
              @for (u of remindersResponse()?.smsUsage?.top || []; track u.userId) {
                <tr>
                  <td><a [routerLink]="['/users', u.userId]">{{ u.fullName }}</a><div class="muted small">{{ u.email }}</div></td>
                  <td>{{ u.planName }}</td>
                  <td class="num">{{ u.used }}</td>
                  <td class="num">{{ u.cap }}</td>
                  <td style="min-width: 130px">
                    @if (u.atCap) { <span class="badge badge-amber">at cap</span> }
                    <div class="feature-bar" style="margin-top: 4px"><div class="feature-bar-fill" [style.width.%]="u.pct"></div></div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="empty">No reminder SMS usage recorded this month.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  `,
})
export class AdminSystemPage implements OnInit, OnDestroy {
  private api = inject(AdminApiService);
  private toast = inject(ToastService);
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

  readonly tab = signal<SystemTab>('queues');
  readonly busyId = signal('');

  readonly webhookTabs: { label: string; value: string }[] = [
    { label: 'All', value: '' },
    { label: 'Failed', value: 'failed' },
    { label: 'Processing', value: 'processing' },
    { label: 'Processed', value: 'processed' },
  ];
  readonly jobTabs: { label: string; value: string }[] = [
    { label: 'All', value: '' },
    { label: 'Pending', value: 'pending' },
    { label: 'Failed', value: 'failed' },
    { label: 'Done', value: 'done' },
  ];

  readonly webhookStatus = signal('');
  readonly webhooks = signal<WebhookEventRow[]>([]);
  readonly webhookPage = signal(1);
  readonly webhookPages = signal(1);
  readonly webhookTotal = signal(0);
  readonly loadingWebhooks = signal(true);
  readonly webhookError = signal('');

  readonly jobStatus = signal('');
  readonly jobs = signal<BackgroundJobRow[]>([]);
  readonly jobCounts = signal({ pending: 0, processing: 0, done: 0, failed: 0 });
  readonly jobPage = signal(1);
  readonly jobPages = signal(1);
  readonly jobTotal = signal(0);
  readonly loadingJobs = signal(true);
  readonly jobError = signal('');

  readonly reminders = signal<AdminReminderRow[]>([]);
  readonly remindersResponse = signal<import('../../core/models').AdminRemindersResponse | null>(null);
  readonly reminderCounts = signal({ sent: 0, failed: 0, pending: 0, email: { sent: 0, failed: 0 }, sms: { sent: 0, failed: 0 } });
  readonly reminderPage = signal(1);
  readonly reminderPages = signal(1);
  readonly reminderTotal = signal(0);
  readonly loadingReminders = signal(false);
  readonly reminderError = signal('');
  readonly reminderQ = signal('');
  readonly reminderStatusInput = signal('');
  readonly reminderChannelInput = signal('');
  readonly reminderKindInput = signal('');
  private reminderApplied = { q: '', status: '', channel: '', kind: '' };

  ngOnInit(): void {
    this.reload();
    this.refreshTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (this.tab() === 'queues') {
        if (!this.loadingWebhooks() && !this.loadingJobs()) {
          this.loadWebhooks(this.webhookPage(), true);
          this.loadJobs(this.jobPage(), true);
        }
      } else if (!this.loadingReminders()) {
        this.loadReminders(this.reminderPage(), true);
      }
    }, 30000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = null;
  }

  switchTab(tab: SystemTab): void {
    if (this.tab() === tab) return;
    this.tab.set(tab);
    if (tab === 'reminders') this.loadReminders(1);
    else {
      this.loadWebhooks(1);
      this.loadJobs(1);
    }
  }

  reload(): void {
    if (this.tab() === 'queues') {
      this.loadWebhooks(1);
      this.loadJobs(1);
    } else {
      this.loadReminders(1);
    }
  }

  setWebhookStatus(status: string): void {
    this.webhookStatus.set(status);
    this.loadWebhooks(1);
  }

  setJobStatus(status: string): void {
    this.jobStatus.set(status);
    this.loadJobs(1);
  }

  applyReminderFilter(): void {
    this.reminderApplied = {
      q: this.reminderQ().trim(),
      status: this.reminderStatusInput(),
      channel: this.reminderChannelInput(),
      kind: this.reminderKindInput(),
    };
    this.loadReminders(1);
  }

  loadWebhooks(page = 1, silent = false): void {
    if (!silent) {
      this.loadingWebhooks.set(true);
      this.webhookError.set('');
    }
    this.api.webhooks({ page, limit: 25, status: this.webhookStatus() || undefined }).subscribe({
      next: (res) => {
        this.webhooks.set(res.items);
        this.webhookPage.set(res.page);
        this.webhookPages.set(res.totalPages);
        this.webhookTotal.set(res.total);
        this.webhookError.set('');
        this.loadingWebhooks.set(false);
      },
      error: (err: unknown) => {
        if (!silent || this.webhooks().length === 0) this.webhookError.set(apiErrorMessage(err, 'Could not load webhook events.'));
        this.loadingWebhooks.set(false);
      },
    });
  }

  loadJobs(page = 1, silent = false): void {
    if (!silent) {
      this.loadingJobs.set(true);
      this.jobError.set('');
    }
    this.api.jobs({ page, limit: 25, status: this.jobStatus() || undefined }).subscribe({
      next: (res) => {
        this.jobs.set(res.items);
        this.jobCounts.set(res.counts);
        this.jobPage.set(res.page);
        this.jobPages.set(res.totalPages);
        this.jobTotal.set(res.total);
        this.jobError.set('');
        this.loadingJobs.set(false);
      },
      error: (err: unknown) => {
        if (!silent || this.jobs().length === 0) this.jobError.set(apiErrorMessage(err, 'Could not load background jobs.'));
        this.loadingJobs.set(false);
      },
    });
  }

  loadReminders(page = 1, silent = false): void {
    if (!silent) {
      this.loadingReminders.set(true);
      this.reminderError.set('');
    }
    this.api
      .reminders({
        page,
        limit: 30,
        q: this.reminderApplied.q || undefined,
        status: this.reminderApplied.status || undefined,
        channel: this.reminderApplied.channel || undefined,
        kind: this.reminderApplied.kind || undefined,
      })
      .subscribe({
        next: (res) => {
          this.reminders.set(res.items);
          this.remindersResponse.set(res);
          this.reminderCounts.set(res.counts);
          this.reminderPage.set(res.page);
          this.reminderPages.set(res.totalPages);
          this.reminderTotal.set(res.total);
          this.reminderError.set('');
          this.loadingReminders.set(false);
        },
        error: (err: unknown) => {
          if (!silent || this.reminders().length === 0) this.reminderError.set(apiErrorMessage(err, 'Could not load reminders.'));
          this.loadingReminders.set(false);
        },
      });
  }

  retryWebhook(w: WebhookEventRow): void {
    if (this.busyId()) return;
    if (!window.confirm(`Replay webhook ${w.eventId} (${w.type})?`)) return;
    this.busyId.set(w.id);
    this.api.retryWebhook(w.id).subscribe({
      next: () => {
        this.busyId.set('');
        this.toast.success('Webhook replayed successfully ✓');
        this.loadWebhooks(this.webhookPage());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'The webhook could not be processed.'));
        this.loadWebhooks(this.webhookPage());
      },
    });
  }

  retryJob(j: BackgroundJobRow): void {
    if (this.busyId()) return;
    this.busyId.set(j.id);
    this.api.retryJob(j.id).subscribe({
      next: () => {
        this.busyId.set('');
        this.toast.success('Job queued for retry ✓');
        this.loadJobs(this.jobPage());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not requeue the job.'));
      },
    });
  }

  cancelJob(j: BackgroundJobRow): void {
    if (this.busyId()) return;
    if (!window.confirm('Cancel this pending/processing job? It will be marked failed with “Cancelled by admin”.')) return;
    this.busyId.set(j.id);
    this.api.cancelJob(j.id).subscribe({
      next: () => {
        this.busyId.set('');
        this.toast.success('Job cancelled');
        this.loadJobs(this.jobPage());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not cancel the job.'));
      },
    });
  }

  retryReminder(r: AdminReminderRow): void {
    if (this.busyId()) return;
    if (!window.confirm(`Retry this ${r.channel} reminder?`)) return;
    this.busyId.set(r.id);
    this.api.retryReminder(r.id).subscribe({
      next: () => {
        this.busyId.set('');
        this.toast.success('Reminder sent ✓');
        this.loadReminders(this.reminderPage());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'The reminder could not be resent.'));
        this.loadReminders(this.reminderPage());
      },
    });
  }

  runReminders(): void {
    if (this.busyId()) return;
    if (!window.confirm('Run the reminder sweep now? Eligible unpaid invoices may receive email/SMS reminders immediately.')) return;
    this.busyId.set('sweep');
    this.api.runReminders().subscribe({
      next: (res) => {
        this.busyId.set('');
        const s = res.summary || {};
        this.toast.success(`Sweep complete — email ${s['sentEmail'] || 0}, SMS ${s['sentSms'] || 0}, failed ${s['failed'] || 0}`);
        this.loadReminders(1);
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not run the reminder sweep.'));
      },
    });
  }

  date(value: string | null | undefined): string {
    return formatDate(value, true);
  }

  webhookBadge(status: string): string {
    if (status === 'processed') return 'badge badge-green';
    if (status === 'failed') return 'badge badge-red';
    if (status === 'processing') return 'badge badge-amber';
    return 'badge badge-grey';
  }

  jobBadge(status: string): string {
    if (status === 'done') return 'badge badge-green';
    if (status === 'failed') return 'badge badge-red';
    if (status === 'processing') return 'badge badge-amber';
    return 'badge badge-blue';
  }
}
