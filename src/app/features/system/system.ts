import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { AdminApiService } from '../../core/api.service';
import { apiErrorMessage, formatDate } from '../../core/format.utils';
import { BackgroundJobRow, WebhookEventRow } from '../../core/models';

@Component({
  selector: 'app-admin-system',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Webhooks & background jobs</h1>
        <p class="sub">Paystack webhook inbox (failed events are retried hourly) and the durable notification/job queue · auto-refreshes every 30s.</p>
      </div>
      <button class="btn btn-sm" type="button" (click)="reload()" [disabled]="loadingWebhooks() || loadingJobs()">Refresh</button>
    </div>

    <!-- Webhooks -->
    <div class="card">
      <div class="toolbar">
        <h2 class="sub-h" style="margin: 0">Paystack webhooks</h2>
        <div class="pill-tabs">
          @for (s of webhookTabs; track s.value) {
            <button type="button" class="btn btn-sm" [class.active]="webhookStatus() === s.value" (click)="setWebhookStatus(s.value)">
              {{ s.label }}
            </button>
          }
        </div>
      </div>
      @if (webhookError()) {
        <div class="error-box" role="alert">{{ webhookError() }}</div>
      }
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Event</th>
              <th>Type</th>
              <th>Status</th>
              <th class="num">Attempts</th>
              <th>Last error</th>
              <th>Processed</th>
            </tr>
          </thead>
          <tbody>
            @if (loadingWebhooks()) {
              <tr><td colspan="7" class="empty">Loading webhooks…</td></tr>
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
                </tr>
              } @empty {
                <tr><td colspan="7" class="empty">No webhook events recorded yet.</td></tr>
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
        <div class="pill-tabs">
          @for (s of jobTabs; track s.value) {
            <button type="button" class="btn btn-sm" [class.active]="jobStatus() === s.value" (click)="setJobStatus(s.value)">
              {{ s.label }}
            </button>
          }
        </div>
      </div>
      <div class="kv">
        <div class="kv-item"><div class="k">Pending</div><div class="v">{{ jobCounts().pending }}</div></div>
        <div class="kv-item"><div class="k">Processing</div><div class="v">{{ jobCounts().processing }}</div></div>
        <div class="kv-item"><div class="k">Done</div><div class="v">{{ jobCounts().done }}</div></div>
        <div class="kv-item"><div class="k">Failed (dead-letter)</div><div class="v">{{ jobCounts().failed }}</div></div>
      </div>
      @if (jobError()) {
        <div class="error-box" role="alert">{{ jobError() }}</div>
      }
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Created</th>
              <th>Type</th>
              <th>Status</th>
              <th class="num">Attempts</th>
              <th>Tag / invoice</th>
              <th>Next run</th>
              <th>Last error</th>
              <th>Completed</th>
            </tr>
          </thead>
          <tbody>
            @if (loadingJobs()) {
              <tr><td colspan="8" class="empty">Loading jobs…</td></tr>
            } @else {
              @for (j of jobs(); track j.id) {
                <tr>
                  <td class="num">{{ date(j.createdAt) }}</td>
                  <td class="mono">{{ j.type }}</td>
                  <td><span [class]="jobBadge(j.status)">{{ j.status }}</span></td>
                  <td class="num">{{ j.attempts }}/{{ j.maxAttempts }}</td>
                  <td class="small">
                    {{ j.tag || '—' }}
                    @if (j.invoiceId) {
                      <div class="muted small mono">{{ j.invoiceId }}</div>
                    }
                  </td>
                  <td class="num">{{ j.status === 'pending' ? date(j.nextRunAt) : '—' }}</td>
                  <td class="small">{{ j.lastError || '—' }}</td>
                  <td class="num">{{ j.completedAt ? date(j.completedAt) : '—' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="8" class="empty">No background jobs yet.</td></tr>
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
  `,
})
export class AdminSystemPage implements OnInit, OnDestroy {
  private api = inject(AdminApiService);
  private refreshTimer: ReturnType<typeof setInterval> | null = null;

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

  ngOnInit(): void {
    this.reload();
    // Silent auto-refresh keeps webhook/job statuses live (paused while the tab is hidden).
    this.refreshTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (this.loadingWebhooks() || this.loadingJobs()) return;
      this.loadWebhooks(this.webhookPage(), true);
      this.loadJobs(this.jobPage(), true);
    }, 30000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = null;
  }

  reload(): void {
    this.loadWebhooks(1);
    this.loadJobs(1);
  }

  setWebhookStatus(status: string): void {
    this.webhookStatus.set(status);
    this.loadWebhooks(1);
  }

  setJobStatus(status: string): void {
    this.jobStatus.set(status);
    this.loadJobs(1);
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
