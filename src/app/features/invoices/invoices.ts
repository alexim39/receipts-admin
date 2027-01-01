import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { apiErrorMessage, formatDate, formatMoney, statusBadgeClass, statusLabel, teamRoleLabel } from '../../core/format.utils';
import { AdminInvoiceRow } from '../../core/models';

@Component({
  selector: 'app-admin-invoices',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Invoices</h1>
        <p class="sub">{{ total() }} invoice{{ total() === 1 ? '' : 's' }} and receipt{{ total() === 1 ? '' : 's' }} across all accounts.</p>
      </div>
    </div>

    <div class="card">
      <form class="toolbar" (ngSubmit)="applyFilter()">
        <input
          class="input"
          name="q"
          type="search"
          placeholder="Search number, customer, branch or issuer…"
          aria-label="Search invoices"
          [ngModel]="searchInput()"
          (ngModelChange)="searchInput.set($event)"
        />
        <select class="select" name="status" aria-label="Filter by status" [ngModel]="statusInput()" (ngModelChange)="statusInput.set($event)">
          <option value="">All statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partly paid</option>
          <option value="UNPAID">Not paid</option>
        </select>
        <button class="btn btn-primary" type="submit">Search</button>
      </form>

      @if (error()) {
        <div class="error-box" role="alert">{{ error() }} <button class="btn btn-sm" type="button" (click)="load(page())">Retry</button></div>
      }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Number</th>
              <th>Customer</th>
              <th>Branch / Issued by</th>
              <th>Owner</th>
              <th>Business</th>
              <th class="num">Total</th>
              <th class="num">Balance</th>
              <th>Status</th>
              <th class="num">Issued</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="9" class="empty">Loading invoices…</td></tr>
            } @else {
              @for (i of items(); track i.id) {
                <tr>
                  <td class="mono">
                    {{ i.documentType === 'RECEIPT' ? i.receiptNumber || i.invoiceNumber : i.invoiceNumber }}
                    @if (i.isDeleted) { <span class="badge badge-red">deleted</span> }
                  </td>
                  <td>{{ i.customerName || '—' }}</td>
                  <td>
                    {{ i.locationName || '—' }}
                    @if (i.issuedBy) {
                      <div class="muted small">{{ i.issuedBy.fullName }} · {{ roleText(i.issuedBy.role) }}</div>
                    }
                  </td>
                  <td>
                    @if (i.ownerId) {
                      <a [routerLink]="['/users', i.ownerId]">{{ i.ownerName || '—' }}</a>
                    } @else {
                      {{ i.ownerName || '—' }}
                    }
                    <div class="muted small">{{ i.ownerPhone || '' }}</div>
                  </td>
                  <td>{{ i.businessName || '—' }}</td>
                  <td class="num">{{ money(i.grandTotalMinor, i.currencyCode) }}</td>
                  <td class="num">{{ money(i.balanceDueMinor, i.currencyCode) }}</td>
                  <td><span [class]="statusClass(i.status)">{{ statusText(i.status) }}</span></td>
                  <td class="num">{{ date(i.finalizedAt) }}</td>
                </tr>
              } @empty {
                <tr><td colspan="9" class="empty">No invoices match this filter.</td></tr>
              }
            }
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span class="pager-info">Page {{ page() }} of {{ totalPages() }} · {{ total() }} documents</span>
        <div>
          <button class="btn btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="goTo(page() - 1)">← Previous</button>
          <button class="btn btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="goTo(page() + 1)">Next →</button>
        </div>
      </div>
    </div>
  `,
})
export class AdminInvoicesPage implements OnInit {
  private api = inject(AdminApiService);

  readonly items = signal<AdminInvoiceRow[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly q = signal('');
  readonly status = signal('');
  readonly searchInput = signal('');
  readonly statusInput = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    this.api.invoices({ q: this.q(), status: this.status(), page, limit: 20 }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load invoices.'));
        this.loading.set(false);
      },
    });
  }

  applyFilter(): void {
    this.q.set(this.searchInput().trim());
    this.status.set(this.statusInput());
    this.load(1);
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || this.loading()) return;
    this.load(page);
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency);
  }

  date(value: string | null | undefined): string {
    return formatDate(value);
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
}
