import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { apiErrorMessage, formatDate, formatMoney, statusBadgeClass, statusLabel, teamRoleLabel } from '../../core/format.utils';
import { AdminInvoiceDetail } from '../../core/models';

@Component({
  selector: 'app-admin-invoice-detail',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="small" style="margin: 0 0 12px"><a routerLink="/invoices">← All invoices</a></p>

    @if (loading() && !detail()) {
      <div class="card"><div class="boot">Loading invoice…</div></div>
    }
    @if (error()) {
      <div class="card">
        <h2>We couldn't load this invoice</h2>
        <p class="muted">{{ error() }}</p>
        <button class="btn" type="button" (click)="load()">Retry</button>
      </div>
    }

    @if (detail(); as d) {
      @let inv = d.invoice;
      <div class="topbar">
        <div>
          <h1>
            {{ inv.documentType === 'RECEIPT' ? inv.receiptNumber || inv.invoiceNumber : inv.invoiceNumber }}
            <span [class]="statusClass(inv.status)">{{ statusText(inv.status) }}</span>
            @if (inv.isDeleted) { <span class="badge badge-red">deleted</span> }
            @if (inv.paymentClaimedAt) { <span class="badge badge-amber">payment claimed</span> }
            @if (inv.shareRevoked) { <span class="badge badge-grey">link revoked</span> }
          </h1>
          <p class="sub">
            {{ inv.documentType === 'INVOICE' ? 'Invoice' : 'Receipt' }} · {{ money(inv.grandTotalMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }} ·
            issued {{ date(inv.finalizedAt) }}
            @if (inv.locationName) { · {{ inv.locationName }} }
            @if (inv.issuedBy) { · issued by {{ inv.issuedBy.fullName }} ({{ role(inv.issuedBy.role) }}) }
          </p>
        </div>
        <div class="table-actions">
          <button class="btn btn-sm" type="button" [disabled]="busy() === 'pdf'" (click)="downloadPdf(d)">
            {{ busy() === 'pdf' ? 'Preparing…' : 'Download PDF' }}
          </button>
          <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="load()">{{ loading() ? 'Refreshing…' : 'Refresh' }}</button>
        </div>
      </div>

      <div class="card">
        <div class="table-actions">
          @if (inv.publicSlug && !inv.shareRevoked && !inv.isDeleted) {
            <button class="btn btn-sm" type="button" (click)="copyLink(d.publicUrl)">Copy public link</button>
            <a class="btn btn-sm" [href]="d.publicUrl" target="_blank" rel="noopener">Open public link ↗</a>
          }
          @if (inv.isDeleted) {
            <button class="btn btn-sm btn-primary" type="button" [disabled]="busy() === 'restore'" (click)="restore(d)">
              {{ busy() === 'restore' ? 'Restoring…' : 'Restore invoice' }}
            </button>
          } @else {
            <button class="btn btn-sm btn-danger" type="button" [disabled]="busy() === 'delete'" (click)="softDelete(d)">
              {{ busy() === 'delete' ? 'Deleting…' : 'Soft delete' }}
            </button>
          }
          @if (inv.shareRevoked) {
            <button class="btn btn-sm" type="button" [disabled]="busy() === 'regenerate'" (click)="regenerate(d)">
              {{ busy() === 'regenerate' ? 'Regenerating…' : 'Regenerate link' }}
            </button>
          } @else if (inv.publicSlug) {
            <button class="btn btn-sm" type="button" [disabled]="busy() === 'revoke'" (click)="revoke(d)">
              {{ busy() === 'revoke' ? 'Revoking…' : 'Revoke link' }}
            </button>
          }
          @if (inv.paymentClaimedAt) {
            <button class="btn btn-sm" type="button" [disabled]="busy() === 'claim'" (click)="resolveClaim(d)">
              {{ busy() === 'claim' ? 'Clearing…' : 'Mark claim reviewed' }}
            </button>
          }
        </div>
      </div>

      <div class="detail-grid-cards">
        <div>
          <div class="card">
            <h2>Document</h2>
            <dl class="detail-list" style="margin-bottom: 14px">
              <dt>Invoice number</dt><dd class="mono">{{ inv.invoiceNumber }}</dd>
              @if (inv.receiptNumber) { <dt>Receipt number</dt><dd class="mono">{{ inv.receiptNumber }}</dd> }
              <dt>Status</dt><dd>{{ statusText(inv.status) }}</dd>
              <dt>Customer</dt><dd>{{ inv.customer?.name || '—' }}@if (inv.customer?.phone) { · {{ inv.customer?.phone }} }@if (inv.customer?.email) { · {{ inv.customer?.email }} }</dd>
              <dt>Customer address</dt><dd>{{ inv.customer?.address || '—' }}</dd>
              <dt>Issue / due</dt><dd>{{ inv.finalizedAt ? date(inv.finalizedAt) : '—' }}@if (inv.dueDate) { · due {{ inv.dueDate }} }</dd>
              <dt>Branch</dt><dd>{{ inv.locationName || '—' }}</dd>
              <dt>Issued by</dt><dd>@if (inv.issuedBy) { {{ inv.issuedBy.fullName }} ({{ role(inv.issuedBy.role) }}) } @else { — }</dd>
              <dt>Share link</dt><dd>@if (inv.publicSlug) { <span class="mono small">{{ inv.shareRevoked ? 'revoked' : 'active' }}</span> } @else { — }</dd>
              @if (inv.lastReminderSentAt) { <dt>Last reminder</dt><dd>{{ date(inv.lastReminderSentAt, true) }}</dd> }
              @if (inv.paymentClaimedAt) { <dt>Payment claimed</dt><dd>{{ date(inv.paymentClaimedAt, true) }}</dd> }
            </dl>

            <h3 class="sub-h">Items</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Line total</th></tr></thead>
                <tbody>
                  @for (item of inv.items || []; track $index) {
                    <tr>
                      <td>{{ item.description }}</td>
                      <td class="num">{{ item.quantity }}</td>
                      <td class="num">{{ money(item.unitPriceMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</td>
                      <td class="num">{{ money(item.lineTotalMinor ?? item.unitPriceMinor * item.quantity, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="4" class="empty">No line items.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <dl class="detail-list" style="margin-top: 12px">
              @if (inv.subTotalMinor !== undefined) { <dt>Subtotal</dt><dd>{{ money(inv.subTotalMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</dd> }
              @if (inv.discountMinor) { <dt>Discount</dt><dd>−{{ money(inv.discountMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</dd> }
              @if (inv.vatRate) { <dt>VAT ({{ inv.vatRate }}%)</dt><dd>{{ money(inv.vatMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</dd> }
              <dt>Total</dt><dd>{{ money(inv.grandTotalMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</dd>
              <dt>Paid / balance</dt><dd>{{ money(inv.amountPaidMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }} paid · {{ money(inv.balanceDueMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }} due</dd>
            </dl>
            @if (inv.notes) {
              <h3 class="sub-h">Notes</h3>
              <p class="small pre-line">{{ inv.notes }}</p>
            }
          </div>

          <div class="card">
            <h2>Payments &amp; reversals</h2>
            <div class="table-wrap">
              <table>
                <thead><tr><th>When</th><th>Type</th><th>Method</th><th class="num">Amount</th><th>Reference / note</th><th></th></tr></thead>
                <tbody>
                  @for (p of inv.payments || []; track $index) {
                    <tr>
                      <td class="small">{{ date(p.paidAt, true) }}</td>
                      <td>
                        <span [class]="p.type === 'reversal' ? 'badge badge-red' : 'badge badge-green'">{{ p.type }}</span>
                      </td>
                      <td>{{ p.method || '—' }}</td>
                      <td class="num">{{ money(p.amountMinor, inv.currencyCode || inv.businessSnapshot?.currencyCode) }}</td>
                      <td class="small mono">{{ p.reference || p.note || '—' }}@if (p.reversalOf) { <div class="muted small">reversal of {{ p.reversalOf }}</div> }</td>
                      <td class="num">
                        @if (p.type === 'payment' && p._id && !isReversed(d, p._id)) {
                          <button class="btn btn-sm btn-danger" type="button" [disabled]="busy() === 'reverse-' + p._id" (click)="reversePayment(d, p._id)">
                            {{ busy() === 'reverse-' + p._id ? 'Reversing…' : 'Reverse' }}
                          </button>
                        } @else if (p.type === 'payment' && p._id && isReversed(d, p._id)) {
                          <span class="muted small">reversed</span>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="6" class="empty">No payments recorded yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint" style="margin-top: 8px">Reversing a payment restores the balance and status; online payment reversals are not automatically refunded at Paystack — handle refunds in Paystack as needed.</p>
          </div>
        </div>

        <div>
          <div class="card">
            <h2>Owner</h2>
            @if (d.owner; as o) {
              <dl class="detail-list">
                <dt>Account</dt><dd><a [routerLink]="['/users', o.id]">{{ o.fullName || '—' }}</a></dd>
                <dt>Email</dt><dd>{{ o.email || '—' }}</dd>
                <dt>Phone</dt><dd>{{ o.phone || '—' }}</dd>
                <dt>Plan</dt><dd>{{ o.planName }}@if (o.deleted) { · <span class="badge badge-red">deleted</span> }@if (o.accountStatus === 'suspended') { · <span class="badge badge-amber">suspended</span> }</dd>
                <dt>Owner ID</dt><dd class="mono small">{{ o.id }}</dd>
              </dl>
            } @else {
              <p class="muted">Owner not found.</p>
            }
          </div>

          <div class="card">
            <h2>Business snapshot <span class="count">· frozen at issue</span></h2>
            @if (inv.businessSnapshot; as b) {
              <dl class="detail-list">
                <dt>Business</dt><dd>{{ b.businessName || '—' }}</dd>
                <dt>Address</dt><dd>{{ b.address || '—' }}</dd>
                <dt>Phones</dt><dd>{{ b.phones?.length ? b.phones?.join(', ') : '—' }}</dd>
                <dt>Email</dt><dd>{{ b.email || '—' }}</dd>
                <dt>Currency</dt><dd>{{ b.currencyCode || 'NGN' }}</dd>
                <dt>Design</dt><dd>{{ b.templateConfig?.layoutStyle || b.layoutStyle || '—' }}</dd>
                @if (b.location) {
                  <dt>Branch</dt><dd>{{ b.location.name || '—' }}@if (b.location.address) { · {{ b.location.address }} }@if (b.location.phone) { · {{ b.location.phone }} }</dd>
                }
                <dt>Branding</dt><dd>{{ b.logoUrl ? 'Logo' : 'No logo' }} · {{ b.stampOrSignatureUrl ? 'Stamp/signature image' : 'No stamp image' }}</dd>
              </dl>
            } @else {
              <p class="muted">No business snapshot.</p>
            }
          </div>

          <div class="card">
            <h2>Signatures</h2>
            @if (inv.businessSnapshot?.signature; as sig) {
              <p class="small"><strong>Owner signature</strong> · {{ sig['enabled'] === false ? 'disabled' : 'on' }}</p>
              <pre class="code-block">{{ signatureJson(sig) }}</pre>
            } @else {
              <p class="muted small">No owner signature snapshot.</p>
            }
            @if (inv.customerSignature; as csig) {
              <p class="small" style="margin-top: 10px"><strong>Customer signature</strong></p>
              <pre class="code-block">{{ signatureJson(csig) }}</pre>
            } @else {
              <p class="muted small" style="margin-top: 8px">No saved customer signature.</p>
            }
          </div>

          <div class="card">
            <h2>Activity <span class="count">· latest 25</span></h2>
            @for (a of d.audit; track a.id) {
              <div class="audit-row">
                <div>
                  <span class="mono small">{{ a.action }}</span>
                  <div class="muted small">{{ date(a.createdAt, true) }} · {{ a.actorName || a.actorType }}</div>
                </div>
                <span class="badge badge-grey">{{ a.actorType }}</span>
              </div>
            } @empty {
              <p class="muted small" style="margin: 0">No audit events recorded for this invoice.</p>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class AdminInvoiceDetailPage implements OnInit {
  private api = inject(AdminApiService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  readonly detail = signal<AdminInvoiceDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal('');

  private invoiceId = '';

  ngOnInit(): void {
    this.invoiceId = this.route.snapshot.paramMap.get('id') || '';
    this.load();
  }

  load(): void {
    if (!this.invoiceId) return;
    this.loading.set(true);
    this.error.set('');
    this.api.invoice(this.invoiceId).subscribe({
      next: (d) => {
        this.detail.set(d);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load this invoice.'));
        this.loading.set(false);
      },
    });
  }

  private run(action: string, request: import('rxjs').Observable<unknown>, success: string): void {
    if (this.busy()) return;
    this.busy.set(action);
    request.subscribe({
      next: () => {
        this.busy.set('');
        this.toast.success(success);
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set('');
        this.toast.error(apiErrorMessage(err, 'The action could not be completed.'));
      },
    });
  }

  downloadPdf(d: AdminInvoiceDetail): void {
    if (this.busy()) return;
    this.busy.set('pdf');
    this.api.invoicePdf(this.invoiceId).subscribe({
      next: (blob) => {
        this.busy.set('');
        this.saveBlob(blob, `${d.invoice.receiptNumber || d.invoice.invoiceNumber || 'invoice'}.pdf`);
      },
      error: (err: unknown) => {
        this.busy.set('');
        this.toast.error(apiErrorMessage(err, 'Could not generate the PDF.'));
      },
    });
  }

  copyLink(url: string): void {
    if (!url) return;
    navigator.clipboard?.writeText(url).then(
      () => this.toast.success('Public link copied ✓'),
      () => this.toast.error('Could not copy the link.')
    );
  }

  revoke(d: AdminInvoiceDetail): void {
    if (!window.confirm('Revoke the public link? Customers will no longer be able to open it until regenerated.')) return;
    this.run('revoke', this.api.revokeInvoiceLink(this.invoiceId), 'Public link revoked ✓');
  }

  regenerate(d: AdminInvoiceDetail): void {
    this.run('regenerate', this.api.regenerateInvoiceLink(this.invoiceId), 'New public link generated ✓');
  }

  softDelete(d: AdminInvoiceDetail): void {
    if (!window.confirm('Soft delete this invoice/receipt? The owner can restore it, and financial history is retained.')) return;
    this.run('delete', this.api.softDeleteInvoice(this.invoiceId), 'Invoice soft-deleted ✓');
  }

  restore(d: AdminInvoiceDetail): void {
    this.run('restore', this.api.restoreInvoice(this.invoiceId), 'Invoice restored ✓');
  }

  resolveClaim(d: AdminInvoiceDetail): void {
    if (!window.confirm('Mark this “I’ve sent payment” claim as reviewed? This only clears the claim flag; record the payment separately if received.')) return;
    this.run('claim', this.api.resolveInvoiceClaim(this.invoiceId), 'Payment claim cleared ✓');
  }

  reversePayment(d: AdminInvoiceDetail, paymentId: string): void {
    if (!window.confirm('Reverse this payment? The invoice balance/status will be recalculated.')) return;
    this.run('reverse-' + paymentId, this.api.reverseInvoicePayment(this.invoiceId, paymentId), 'Payment reversed ✓');
  }

  isReversed(d: AdminInvoiceDetail, paymentId: string): boolean {
    return (d.invoice.payments || []).some((p) => p.type === 'reversal' && p.reversalOf === paymentId);
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  signatureJson(value: unknown): string {
    try {
      return JSON.stringify(value || {}, null, 2);
    } catch {
      return '';
    }
  }

  money(minor: number | null | undefined, currency = 'NGN'): string {
    return formatMoney(minor, currency || 'NGN');
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }

  statusClass(status: string | undefined): string {
    return statusBadgeClass(status);
  }

  statusText(status: string | undefined): string {
    return statusLabel(status);
  }

  role(r: string | null | undefined): string {
    return teamRoleLabel(r);
  }
}
