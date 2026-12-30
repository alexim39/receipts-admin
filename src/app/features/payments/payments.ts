import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import {
  apiErrorMessage,
  formatDate,
  formatMoney,
  paymentMethodLabel,
  statusBadgeClass,
  statusLabel,
} from '../../core/format.utils';
import { AdminPaymentFlag, AdminPaymentFlagsPage, AdminPaymentsResponse } from '../../core/models';

/**
 * Payments & reconciliation (admin):
 *  - every payment/reversal entry across invoices (filters + pagination)
 *  - online (Paystack) reconciliation summary: gross, refunds, net, estimated platform fees
 *  - flagged payments needing a human decision (overpayment, invoice mismatch, invalid) → resolve
 */
@Component({
  selector: 'app-admin-payments',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Payments &amp; reconciliation</h1>
        <p class="sub">
          Every payment recorded across Receipts.online. Reconcile online (Paystack) money and clear flagged payments.
        </p>
      </div>
      <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="refreshAll()">
        {{ loading() ? 'Refreshing…' : 'Refresh' }}
      </button>
    </div>

    @if (payments(); as p) {
      <div class="stat-grid">
        <div class="stat accent">
          <div class="label">Online collected (gross)</div>
          <div class="value">{{ money(p.summary.grossMinor) }}</div>
          <div class="sub">{{ p.summary.paymentsCount }} online payment{{ p.summary.paymentsCount === 1 ? '' : 's' }}</div>
        </div>
        <div class="stat">
          <div class="label">Refunds / reversals</div>
          <div class="value">{{ money(p.summary.refundsMinor) }}</div>
          <div class="sub">{{ p.summary.reversalsCount }} reversal{{ p.summary.reversalsCount === 1 ? '' : 's' }}</div>
        </div>
        <div class="stat">
          <div class="label">Net online</div>
          <div class="value">{{ money(p.summary.netMinor) }}</div>
          <div class="sub">gross − refunds</div>
        </div>
        <div class="stat">
          <div class="label">Est. platform fees</div>
          <div class="value">{{ money(p.summary.estimatedFeesMinor) }}</div>
          <div class="sub">expected fee per online payment</div>
        </div>
        <div class="stat" [class.warn]="p.summary.openFlags > 0">
          <div class="label">Flagged for review</div>
          <div class="value">{{ p.summary.openFlags }}</div>
          <div class="sub">open payment flags</div>
        </div>
      </div>
    }

    @if (error()) {
      <div class="card">
        <div class="error-box" role="alert">{{ error() }}</div>
        <button class="btn" type="button" (click)="loadPayments(payments()?.page || 1)">Retry</button>
      </div>
    }

    <!-- ============ Flagged payments ============ -->
    <div class="card">
      <div class="toolbar" style="justify-content: space-between">
        <h2 style="margin: 0">Payments needing review</h2>
        <div class="pill-tabs" role="group" aria-label="Flag status">
          <button type="button" class="btn btn-sm" [class.active]="flagsStatus() === 'open'" (click)="setFlagsStatus('open')">
            Open ({{ flagsCount('open') }})
          </button>
          <button type="button" class="btn btn-sm" [class.active]="flagsStatus() === 'resolved'" (click)="setFlagsStatus('resolved')">
            Resolved ({{ flagsCount('resolved') }})
          </button>
          <button type="button" class="btn btn-sm" [class.active]="flagsStatus() === 'all'" (click)="setFlagsStatus('all')">All</button>
        </div>
      </div>
      <p class="hint" style="margin-top: 6px">
        Overpayments, payments whose Paystack metadata doesn't match the invoice, and payments that failed validation are never
        credited automatically — review them in the Paystack dashboard first, then mark them here.
      </p>

      @if (flagsLoading() && !flags()) {
        <div class="boot">Loading flagged payments…</div>
      }

      @if (flags(); as f) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Issue</th>
                <th>Reference</th>
                <th>Invoice / customer</th>
                <th class="num">Amount</th>
                <th>Details</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              @for (fl of f.items; track fl.id) {
                <tr>
                  <td class="small">{{ date(fl.createdAt) }}</td>
                  <td><span [class]="flagKindClass(fl.kind)">{{ flagKindLabel(fl.kind) }}</span></td>
                  <td class="mono ref">{{ fl.reference }}</td>
                  <td>
                    {{ fl.invoiceNumber || '—' }}
                    <div class="muted small">{{ fl.customerName || '—' }}</div>
                  </td>
                  <td class="num">{{ money(fl.amountMinor, fl.currency || 'NGN') }}</td>
                  <td class="small muted">{{ flagDetails(fl) }}</td>
                  <td>
                    @if (fl.status === 'open') {
                      <input
                        class="input flag-note"
                        type="text"
                        maxlength="300"
                        placeholder="Note (optional)"
                        [ngModel]="flagNote(fl.id)"
                        (ngModelChange)="setFlagNote(fl.id, $event)"
                        [disabled]="resolvingId() === fl.id"
                      />
                      <div class="flag-actions">
                        <button
                          class="btn btn-sm btn-primary"
                          type="button"
                          [disabled]="!!resolvingId()"
                          (click)="resolveFlag(fl, 'refunded')"
                        >
                          {{ resolvingId() === fl.id ? 'Saving…' : 'Mark refunded' }}
                        </button>
                        <button class="btn btn-sm" type="button" [disabled]="!!resolvingId()" (click)="resolveFlag(fl, 'ignored')">
                          Ignore
                        </button>
                      </div>
                    } @else {
                      <span class="badge badge-green">{{ flagResolutionLabel(fl) }}</span>
                      <div class="muted small">
                        {{ fl.resolvedByName || 'Admin' }}@if (fl.resolvedAt) { · {{ date(fl.resolvedAt) }} }
                      </div>
                      @if (fl.note) {
                        <div class="small">{{ fl.note }}</div>
                      }
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="empty">
                    {{ flagsStatus() === 'open' ? 'Nothing needs review — all flagged payments are resolved.' : 'No flagged payments in this view.' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        @if (f.totalPages > 1) {
          <div class="pager">
            <span class="pager-info">Page {{ f.page }} of {{ f.totalPages }} · {{ f.total }} flagged payment{{ f.total === 1 ? '' : 's' }}</span>
            <div>
              <button class="btn btn-sm" type="button" [disabled]="f.page <= 1 || flagsLoading()" (click)="flagsPage(f.page - 1)">← Previous</button>
              <button class="btn btn-sm" type="button" [disabled]="f.page >= f.totalPages || flagsLoading()" (click)="flagsPage(f.page + 1)">Next →</button>
            </div>
          </div>
        }
      }
    </div>

    <!-- ============ All payments ============ -->
    <div class="card">
      <h2>Payment entries</h2>
      <form class="toolbar" (ngSubmit)="applyFilters()">
        <select class="select" name="method" aria-label="Filter by method" [ngModel]="methodInput()" (ngModelChange)="methodInput.set($event)">
          <option value="">All methods</option>
          <option value="online">Online (Paystack)</option>
          <option value="transfer">Bank transfer</option>
          <option value="cash">Cash</option>
          <option value="pos">POS</option>
          <option value="other">Other</option>
        </select>
        <select class="select" name="type" aria-label="Filter by type" [ngModel]="typeInput()" (ngModelChange)="typeInput.set($event)">
          <option value="">Payments &amp; reversals</option>
          <option value="payment">Payments only</option>
          <option value="reversal">Reversals only</option>
        </select>
        <input
          class="input"
          name="q"
          type="search"
          placeholder="Search reference, invoice or customer…"
          aria-label="Search payments"
          [ngModel]="searchInput()"
          (ngModelChange)="searchInput.set($event)"
        />
        <button class="btn btn-primary" type="submit">Search</button>
      </form>

      @if (payments(); as page) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Invoice</th>
                <th>Owner / business</th>
                <th>Type</th>
                <th>Method</th>
                <th class="num">Amount</th>
                <th class="num">Est. fee</th>
                <th>Invoice status</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              @if (loading() && !page.items.length) {
                <tr><td colspan="9" class="empty">Loading payments…</td></tr>
              } @else {
                @for (row of page.items; track row.id) {
                  <tr>
                    <td class="small">{{ date(row.paidAt) }}</td>
                    <td>
                      <span class="mono">{{ row.invoiceNumber }}</span>
                      @if (row.documentType === 'RECEIPT' && row.receiptNumber) {
                        <div class="muted small">{{ row.receiptNumber }}</div>
                      }
                      <div class="muted small">{{ row.customerName || '—' }}</div>
                    </td>
                    <td>
                      <a [routerLink]="['/users', row.ownerId]">{{ row.ownerName || '—' }}</a>
                      <div class="muted small">{{ row.businessName || row.ownerPhone }}</div>
                    </td>
                    <td>
                      @if (row.type === 'reversal') {
                        <span class="badge badge-red">Reversal</span>
                      } @else {
                        <span class="badge badge-green">Payment</span>
                      }
                    </td>
                    <td>{{ methodLabel(row.method) }}</td>
                    <td class="num">{{ row.type === 'reversal' ? '−' : '' }}{{ money(row.amountMinor, row.currencyCode) }}</td>
                    <td class="num">{{ row.platformFeeMinor !== null ? money(row.platformFeeMinor, row.currencyCode) : '—' }}</td>
                    <td>
                      <span [class]="statusClass(row.invoiceStatus)">{{ statusText(row.invoiceStatus) }}</span>
                      @if (row.isDeleted) {
                        <span class="badge badge-red">deleted</span>
                      }
                    </td>
                    <td class="mono ref">{{ row.providerReference || row.reference || '—' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="9" class="empty">No payments match this filter.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>

        <div class="pager">
          <span class="pager-info">Page {{ page.page }} of {{ page.totalPages }} · {{ page.total }} entries</span>
          <div>
            <button class="btn btn-sm" type="button" [disabled]="page.page <= 1 || loading()" (click)="goToPaymentPage(page.page - 1)">← Previous</button>
            <button class="btn btn-sm" type="button" [disabled]="page.page >= page.totalPages || loading()" (click)="goToPaymentPage(page.page + 1)">Next →</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class AdminPaymentsPage implements OnInit {
  private api = inject(AdminApiService);
  private toast = inject(ToastService);

  readonly payments = signal<AdminPaymentsResponse | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly flags = signal<AdminPaymentFlagsPage | null>(null);
  readonly flagsStatus = signal<'open' | 'resolved' | 'all'>('open');
  readonly flagsLoading = signal(true);
  readonly resolvingId = signal('');
  readonly flagNotes = signal<Record<string, string>>({});

  // Filters (applied + form inputs)
  readonly method = signal('');
  readonly type = signal('');
  readonly q = signal('');
  readonly methodInput = signal('');
  readonly typeInput = signal('');
  readonly searchInput = signal('');

  ngOnInit(): void {
    this.loadPayments(1);
    this.loadFlags('open', 1);
  }

  refreshAll(): void {
    this.loadPayments(this.payments()?.page || 1);
    this.loadFlags(this.flagsStatus(), this.flags()?.page || 1);
  }

  loadPayments(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    this.api.payments({ q: this.q(), method: this.method(), type: this.type(), page, limit: 25 }).subscribe({
      next: (res) => {
        this.payments.set(res);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load payments.'));
        this.loading.set(false);
      },
    });
  }

  applyFilters(): void {
    this.q.set(this.searchInput().trim());
    this.method.set(this.methodInput());
    this.type.set(this.typeInput());
    this.loadPayments(1);
  }

  goToPaymentPage(page: number): void {
    const p = this.payments();
    if (!p || page < 1 || page > p.totalPages || this.loading()) return;
    this.loadPayments(page);
  }

  loadFlags(status: 'open' | 'resolved' | 'all', page = 1): void {
    this.flagsLoading.set(true);
    this.api.paymentFlags({ status, page, limit: 10 }).subscribe({
      next: (res) => {
        this.flags.set(res);
        this.flagsLoading.set(false);
      },
      error: (err: unknown) => {
        this.flagsLoading.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not load flagged payments.'));
      },
    });
  }

  setFlagsStatus(status: 'open' | 'resolved' | 'all'): void {
    this.flagsStatus.set(status);
    this.loadFlags(status, 1);
  }

  flagsPage(page: number): void {
    const f = this.flags();
    if (!f || page < 1 || page > f.totalPages || this.flagsLoading()) return;
    this.loadFlags(this.flagsStatus(), page);
  }

  flagsCount(status: 'open' | 'resolved'): number {
    return this.flags()?.counts[status] ?? 0;
  }

  setFlagNote(id: string, value: string): void {
    this.flagNotes.update((m) => ({ ...m, [id]: value }));
  }

  flagNote(id: string): string {
    return this.flagNotes()[id] ?? '';
  }

  resolveFlag(flag: AdminPaymentFlag, resolution: 'refunded' | 'ignored'): void {
    if (this.resolvingId()) return;
    this.resolvingId.set(flag.id);
    this.api.resolveFlag(flag.id, { resolution, note: this.flagNote(flag.id).trim() }).subscribe({
      next: () => {
        this.resolvingId.set('');
        this.toast.success(resolution === 'refunded' ? 'Marked as refunded ✓' : 'Marked as ignored ✓');
        this.flagNotes.update((m) => {
          const next = { ...m };
          delete next[flag.id];
          return next;
        });
        this.loadFlags(this.flagsStatus(), this.flags()?.page || 1);
        this.loadPayments(this.payments()?.page || 1);
      },
      error: (err: unknown) => {
        this.resolvingId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not update this flag.'));
      },
    });
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency);
  }

  date(value: string | null | undefined): string {
    return formatDate(value, true);
  }

  methodLabel(method: string): string {
    return paymentMethodLabel(method);
  }

  statusClass(status: string | undefined): string {
    return statusBadgeClass(status);
  }

  statusText(status: string | undefined): string {
    return statusLabel(status);
  }

  flagKindLabel(kind: AdminPaymentFlag['kind']): string {
    switch (kind) {
      case 'overpayment':
        return 'Overpayment';
      case 'invoice_mismatch':
        return 'Invoice mismatch';
      default:
        return 'Invalid payment';
    }
  }

  flagKindClass(kind: AdminPaymentFlag['kind']): string {
    return kind === 'overpayment' ? 'badge badge-amber' : 'badge badge-red';
  }

  flagDetails(flag: AdminPaymentFlag): string {
    const d = flag.details || {};
    const pick = (key: string): string => {
      const v = d[key];
      return v === undefined || v === null ? '' : String(v);
    };
    const parts = ['reason', 'error', 'invoiceNumber'].map(pick).filter(Boolean);
    return parts.join(' · ').slice(0, 140) || JSON.stringify(d).slice(0, 140);
  }

  flagResolutionLabel(flag: AdminPaymentFlag): string {
    if (flag.resolution === 'refunded') return 'Refunded';
    if (flag.resolution === 'ignored') return 'Ignored';
    return 'Resolved';
  }
}
