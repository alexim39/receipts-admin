import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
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
      <div class="table-actions">
        <button class="btn btn-sm" type="button" (click)="showClaims()">Payment claims</button>
        <button class="btn btn-sm" type="button" [disabled]="exporting()" (click)="exportCsv()">
          {{ exporting() ? 'Exporting…' : 'Export CSV' }}
        </button>
      </div>
    </div>

    <div class="card">
      <form class="toolbar" (ngSubmit)="applyFilter()">
        <input
          class="input"
          name="q"
          type="search"
          placeholder="Search number, customer, branch, issuer…"
          aria-label="Search invoices"
          [(ngModel)]="form.q"
        />
        <select class="select" name="status" aria-label="Filter by status" [(ngModel)]="form.status">
          <option value="">All statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partly paid</option>
          <option value="UNPAID">Not paid</option>
        </select>
        <input class="input" style="max-width: 160px" name="location" placeholder="Branch / location" aria-label="Filter by branch" [(ngModel)]="form.location" />
        <select class="select" name="issuer" aria-label="Filter by issuer" [(ngModel)]="form.issuer">
          <option value="">All issuers</option>
          <option value="owner">Issued by owner</option>
          <option value="receptionist">Issued by receptionist</option>
        </select>
        <select class="select" name="claimed" aria-label="Filter by payment claim" [(ngModel)]="form.claimed">
          <option value="">All claims</option>
          <option value="1">Claim pending</option>
          <option value="0">No claim</option>
        </select>
        <select class="select" name="deleted" aria-label="Filter by deletion state" [(ngModel)]="form.deleted">
          <option value="">Active &amp; deleted</option>
          <option value="0">Active only</option>
          <option value="1">Deleted only</option>
        </select>
        <select class="select" name="currency" aria-label="Filter by currency" [(ngModel)]="form.currency">
          <option value="">All currencies</option>
          @for (c of currencies; track c) {
            <option [value]="c">{{ c }}</option>
          }
        </select>
        <input class="input" style="max-width: 145px" type="date" name="from" aria-label="Issued from" [(ngModel)]="form.from" />
        <input class="input" style="max-width: 145px" type="date" name="to" aria-label="Issued to" [(ngModel)]="form.to" />
        <button class="btn btn-primary" type="submit">Search</button>
        <button class="btn btn-sm" type="button" (click)="resetFilter()">Reset</button>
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
              <th></th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="10" class="empty">Loading invoices…</td></tr>
            } @else {
              @for (i of items(); track i.id) {
                <tr>
                  <td class="mono" style="white-space: nowrap">
                    <a [routerLink]="['/invoices', i.id]">{{ i.documentType === 'RECEIPT' ? i.receiptNumber || i.invoiceNumber : i.invoiceNumber }}</a>
                    @if (i.isDeleted) { <span class="badge badge-red">deleted</span> }
                    @if (i.paymentClaimed) { <span class="badge badge-amber">claim</span> }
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
                  <td class="num"><a class="btn btn-sm" [routerLink]="['/invoices', i.id]">View</a></td>
                </tr>
              } @empty {
                <tr><td colspan="10" class="empty">No invoices match this filter.</td></tr>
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
  private toast = inject(ToastService);

  readonly currencies = ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES'];
  readonly items = signal<AdminInvoiceRow[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal('');

  form = { q: '', status: '', location: '', issuer: '', claimed: '', deleted: '', currency: '', from: '', to: '' };
  private applied = { ...this.form };

  ngOnInit(): void {
    this.load(1);
  }

  private query(page: number): Record<string, string | number | undefined> {
    return {
      q: this.applied.q.trim() || undefined,
      status: this.applied.status || undefined,
      location: this.applied.location.trim() || undefined,
      issuer: this.applied.issuer || undefined,
      claimed: this.applied.claimed || undefined,
      deleted: this.applied.deleted || undefined,
      currency: this.applied.currency || undefined,
      from: this.applied.from || undefined,
      to: this.applied.to || undefined,
      page,
      limit: 20,
    };
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    const q = this.query(page);
    this.api
      .invoices({
        q: q['q'] as string | undefined,
        status: q['status'] as string | undefined,
        location: q['location'] as string | undefined,
        issuer: q['issuer'] as string | undefined,
        claimed: q['claimed'] as string | undefined,
        deleted: q['deleted'] as string | undefined,
        currency: q['currency'] as string | undefined,
        from: q['from'] as string | undefined,
        to: q['to'] as string | undefined,
        page,
        limit: 20,
      })
      .subscribe({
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
    this.applied = { ...this.form };
    this.load(1);
  }

  resetFilter(): void {
    this.form = { q: '', status: '', location: '', issuer: '', claimed: '', deleted: '', currency: '', from: '', to: '' };
    this.applied = { ...this.form };
    this.load(1);
  }

  showClaims(): void {
    this.form = { ...this.form, claimed: '1', deleted: '0' };
    this.applied = { ...this.form };
    this.load(1);
  }

  exportCsv(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    const q = this.query(1);
    delete q['page'];
    delete q['limit'];
    this.api.exportInvoicesCsv(q).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'receipts-online-invoices.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      error: (err: unknown) => {
        this.exporting.set(false);
        this.toast.error(apiErrorMessage(err, 'Could not export invoices.'));
      },
    });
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
