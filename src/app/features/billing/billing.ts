import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage, feePercent, formatDate, formatMoney, planLabel } from '../../core/format.utils';
import { AdminPaymentAccountRow, AdminPlanOrderRow } from '../../core/models';

type BillingTab = 'orders' | 'payouts';

@Component({
  selector: 'app-admin-billing',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Billing &amp; payouts</h1>
        <p class="sub">Plan orders (upgrades, credits, extensions) and Paystack payout accounts behind online invoice payments.</p>
      </div>
      <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="load(page())">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
    </div>

    <div class="pill-tabs" role="tablist" aria-label="Billing sections">
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'orders'" (click)="switchTab('orders')">Plan orders</button>
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'payouts'" (click)="switchTab('payouts')">Payout accounts</button>
    </div>

    @if (error()) {
      <div class="card"><div class="error-box" role="alert">{{ error() }} <button class="btn btn-sm" type="button" (click)="load(page())">Retry</button></div></div>
    }

    @if (tab() === 'orders') {
      <div class="card">
        <div class="kpi-strip">
          <div class="kpi-mini"><div class="k">Pending</div><div class="v">{{ orderCounts().pending }}</div><div class="s">awaiting payment</div></div>
          <div class="kpi-mini"><div class="k">Processing</div><div class="v">{{ orderCounts().processing }}</div><div class="s">being applied</div></div>
          <div class="kpi-mini"><div class="k">Applied</div><div class="v">{{ orderCounts().applied }}</div><div class="s">plans activated</div></div>
          <div class="kpi-mini"><div class="k">Failed</div><div class="v">{{ orderCounts().failed }}</div><div class="s">provider / checkout issues</div></div>
        </div>
        <form class="toolbar" (ngSubmit)="applyFilter()">
          <input class="input" name="q" type="search" placeholder="Search owner, email, reference…" aria-label="Search plan orders" [ngModel]="searchInput()" (ngModelChange)="searchInput.set($event)" />
          <select class="select" name="status" aria-label="Filter by order status" [ngModel]="statusInput()" (ngModelChange)="statusInput.set($event)">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="applied">Applied</option>
            <option value="failed">Failed</option>
          </select>
          <button class="btn btn-primary" type="submit">Search</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Created</th>
                <th>Owner</th>
                <th>Change</th>
                <th class="num">Due / list</th>
                <th>Status</th>
                <th>Reference</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="7" class="empty">Loading plan orders…</td></tr>
              } @else {
                @for (o of orders(); track o.id) {
                  <tr>
                    <td class="small">{{ date(o.createdAt, true) }}</td>
                    <td>
                      <a [routerLink]="['/users', o.userId]">{{ o.ownerName || '—' }}</a>
                      <div class="muted small">{{ o.ownerEmail || o.ownerPhone || '—' }}</div>
                    </td>
                    <td>
                      {{ planText(o.fromTier) }} → <strong>{{ planText(o.toTier) }}</strong>
                      <div class="muted small">{{ o.changeType }} · {{ o.toPeriod }} · {{ o.periodDays }} days</div>
                    </td>
                    <td class="num">
                      {{ money(o.amountDueMinor, o.currency) }}
                      <div class="muted small">list {{ money(o.listPriceMinor, o.currency) }} · credit {{ money(o.creditMinor, o.currency) }}</div>
                    </td>
                    <td>
                      <span [class]="orderBadge(o)">{{ o.status }}</span>
                      @if (o.olderThan15m && (o.status === 'pending' || o.status === 'processing')) {
                        <div class="muted small">needs attention &gt;15m</div>
                      }
                      @if (o.appliedAt) { <div class="muted small">{{ date(o.appliedAt, true) }}</div> }
                    </td>
                    <td class="small mono">
                      {{ o.reference }}
                      @if (o.providerReference) { <div class="muted small">{{ o.providerReference }}</div> }
                    </td>
                    <td class="num">
                      @if (o.status !== 'applied') {
                        <button class="btn btn-sm" type="button" [disabled]="busyId() === o.id" (click)="verifyOrder(o)">
                          {{ busyId() === o.id ? 'Verifying…' : 'Verify & apply' }}
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="empty">No plan orders match this filter.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="pager">
          <span class="pager-info">Page {{ page() }} of {{ totalPages() }} · {{ total() }} orders</span>
          <div>
            <button class="btn btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="goTo(page() - 1)">← Previous</button>
            <button class="btn btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="goTo(page() + 1)">Next →</button>
          </div>
        </div>
      </div>
    } @else {
      <div class="card">
        <div class="kpi-strip">
          <div class="kpi-mini"><div class="k">Active payout accounts</div><div class="v">{{ accountCounts().active }}</div><div class="s">online payments ready</div></div>
          <div class="kpi-mini"><div class="k">Disabled</div><div class="v">{{ accountCounts().disabled }}</div><div class="s">online payments paused</div></div>
        </div>
        <form class="toolbar" (ngSubmit)="applyFilter()">
          <input class="input" name="q" type="search" placeholder="Search owner, business, bank, subaccount…" aria-label="Search payout accounts" [ngModel]="searchInput()" (ngModelChange)="searchInput.set($event)" />
          <select class="select" name="status" aria-label="Filter by payout status" [ngModel]="statusInput()" (ngModelChange)="statusInput.set($event)">
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
          <button class="btn btn-primary" type="submit">Search</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Business / owner</th>
                <th>Bank account</th>
                <th>Subaccount</th>
                <th>Status</th>
                <th>Fee sync</th>
                <th>Connected</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="7" class="empty">Loading payout accounts…</td></tr>
              } @else {
                @for (a of accounts(); track a.id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/users', a.ownerId]">{{ a.ownerName || '—' }}</a>
                      <div class="muted small">{{ a.businessName || '—' }}</div>
                    </td>
                    <td>
                      {{ a.bankName || '—' }}
                      <div class="muted small">{{ a.accountName || '—' }} · ••••{{ a.accountNumberLast4 }}</div>
                    </td>
                    <td class="mono small">{{ a.subaccountCode || '—' }}</td>
                    <td><span [class]="a.status === 'active' ? 'badge badge-green' : 'badge badge-red'">{{ a.status }}</span></td>
                    <td>
                      @if (a.feeMismatch) {
                        <span class="badge badge-amber">mismatch</span>
                        <div class="muted small">saved {{ fee(a.feeBpsAtSync) }} → plan {{ fee(a.currentFeeBps) }}</div>
                      } @else {
                        <span class="badge badge-green">synced</span>
                        <div class="muted small">plan fee {{ fee(a.currentFeeBps) }}</div>
                      }
                    </td>
                    <td class="small">{{ date(a.connectedAt) }}</td>
                    <td class="num">
                      <div class="table-actions" style="justify-content: flex-end">
                        <button class="btn btn-sm" type="button" [disabled]="busyId() === a.id || !a.subaccountCode" (click)="syncFee(a)">Sync fee</button>
                        <button class="btn btn-sm" type="button" [disabled]="busyId() === a.id" (click)="toggleStatus(a)">
                          {{ a.status === 'active' ? 'Disable' : 'Enable' }}
                        </button>
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="empty">No payout accounts match this filter.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="pager">
          <span class="pager-info">Page {{ page() }} of {{ totalPages() }} · {{ total() }} accounts</span>
          <div>
            <button class="btn btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="goTo(page() - 1)">← Previous</button>
            <button class="btn btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="goTo(page() + 1)">Next →</button>
          </div>
        </div>
        <p class="hint" style="margin-top: 10px">
          Payout fees are stored on the Paystack subaccount when the owner connects. If the owner’s plan fee changes, use
          <strong>Sync fee</strong> to push the current plan percentage to Paystack (requires Paystack to be configured).
        </p>
      </div>
    }
  `,
})
export class AdminBillingPage implements OnInit {
  private api = inject(AdminApiService);
  private toast = inject(ToastService);

  readonly tab = signal<BillingTab>('orders');
  readonly orders = signal<AdminPlanOrderRow[]>([]);
  readonly accounts = signal<AdminPaymentAccountRow[]>([]);
  readonly orderCounts = signal({ pending: 0, processing: 0, applied: 0, failed: 0 });
  readonly accountCounts = signal({ active: 0, disabled: 0 });
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busyId = signal('');
  readonly searchInput = signal('');
  readonly statusInput = signal('');
  readonly q = signal('');
  readonly status = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  switchTab(tab: BillingTab): void {
    if (this.tab() === tab) return;
    this.tab.set(tab);
    this.searchInput.set('');
    this.statusInput.set('');
    this.q.set('');
    this.status.set('');
    this.load(1);
  }

  applyFilter(): void {
    this.q.set(this.searchInput().trim());
    this.status.set(this.statusInput());
    this.load(1);
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    if (this.tab() === 'orders') {
      this.api.planOrders({ q: this.q(), status: this.status(), page, limit: 20 }).subscribe({
        next: (res) => {
          this.orders.set(res.items);
          this.orderCounts.set(res.counts);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
          this.total.set(res.total);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not load plan orders.'));
          this.loading.set(false);
        },
      });
      return;
    }
    this.api.paymentAccounts({ q: this.q(), status: this.status(), page, limit: 20 }).subscribe({
      next: (res) => {
        this.accounts.set(res.items);
        this.accountCounts.set(res.counts);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.total.set(res.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load payout accounts.'));
        this.loading.set(false);
      },
    });
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || this.loading()) return;
    this.load(page);
  }

  verifyOrder(o: AdminPlanOrderRow): void {
    if (this.busyId()) return;
    this.busyId.set(o.id);
    this.api.verifyPlanOrder(o.id).subscribe({
      next: (res) => {
        this.busyId.set('');
        this.toast.success(`Order checked: ${res.order.status} ✓`);
        this.load(this.page());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not verify this plan order.'));
        this.load(this.page());
      },
    });
  }

  syncFee(a: AdminPaymentAccountRow): void {
    if (this.busyId()) return;
    this.busyId.set(a.id);
    this.api.syncPayoutFee(a.id).subscribe({
      next: () => {
        this.busyId.set('');
        this.toast.success('Payout fee synced with Paystack ✓');
        this.load(this.page());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not sync the payout fee.'));
      },
    });
  }

  toggleStatus(a: AdminPaymentAccountRow): void {
    if (this.busyId()) return;
    const next = a.status === 'active' ? 'disabled' : 'active';
    if (typeof window !== 'undefined' && !window.confirm(`${next === 'disabled' ? 'Disable' : 'Enable'} online payments for ${a.businessName || a.ownerName}?`)) return;
    this.busyId.set(a.id);
    this.api.setPayoutStatus(a.id, next).subscribe({
      next: () => {
        this.busyId.set('');
        this.toast.success(`Payout account ${next} ✓`);
        this.load(this.page());
      },
      error: (err: unknown) => {
        this.busyId.set('');
        this.toast.error(apiErrorMessage(err, 'Could not update the payout account.'));
        this.load(this.page());
      },
    });
  }

  planText(plan: string): string {
    return planLabel(plan);
  }

  orderBadge(o: AdminPlanOrderRow): string {
    if (o.status === 'applied') return 'badge badge-green';
    if (o.status === 'failed') return 'badge badge-red';
    if (o.status === 'processing' || o.olderThan15m) return 'badge badge-amber';
    return 'badge badge-grey';
  }

  fee(bps: number | null | undefined): string {
    if (bps === null || bps === undefined) return '—';
    return feePercent(bps);
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency);
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }
}
