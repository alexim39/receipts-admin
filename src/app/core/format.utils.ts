import { HttpErrorResponse } from '@angular/common/http';
import { AcquisitionInfo, AdminUser, InvoiceStatus, PaymentMethod, PlanId } from './models';

/** Format minor units (kobo/cents) as a currency string. */
export function formatMoney(minor: number | null | undefined, currency = 'NGN'): string {
  const n = (Number(minor) || 0) / 100;
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: currency || 'NGN',
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
  }
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return withTime
      ? d.toLocaleString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
      : d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return d.toDateString();
  }
}

export function planLabel(plan: PlanId | string | undefined): string {
  switch (plan) {
    case 'starter':
      return 'Starter';
    case 'pro':
      return 'Pro';
    case 'business':
      return 'Business';
    default:
      return 'Free';
  }
}

export function planBadgeClass(plan: PlanId | string | undefined): string {
  switch (plan) {
    case 'starter':
      return 'badge badge-blue';
    case 'pro':
      return 'badge badge-green';
    case 'business':
      return 'badge badge-purple';
    default:
      return 'badge badge-grey';
  }
}

export function statusBadgeClass(status: InvoiceStatus | string | undefined): string {
  if (status === 'PAID') return 'badge badge-green';
  if (status === 'PARTIAL') return 'badge badge-amber';
  return 'badge badge-grey';
}

export function statusLabel(status: InvoiceStatus | string | undefined): string {
  if (status === 'PAID') return 'Paid';
  if (status === 'PARTIAL') return 'Partly paid';
  return 'Not paid';
}

export function paymentMethodLabel(method: PaymentMethod | string | undefined): string {
  switch (method) {
    case 'cash':
      return 'Cash';
    case 'transfer':
      return 'Bank transfer';
    case 'pos':
      return 'POS';
    case 'online':
      return 'Online (Paystack)';
    default:
      return method || 'Other';
  }
}

export function feePercent(bps: number): string {
  const pct = (Number(bps) || 0) / 100;
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${text}%`;
}

/** Human label for where a signup came from (shown in Users list + user detail). */
export function acquisitionLabel(acq: AcquisitionInfo | null | undefined): string {
  if (!acq) return 'Direct';
  if (acq.kind === 'receipt') {
    return `Receipt referral · ${acq.referrerBusinessName || 'a business'}`;
  }
  if (acq.kind === 'campaign' && acq.ref) {
    return `Campaign · ${acq.ref}`;
  }
  if (acq.utmSource) return `UTM · ${acq.utmSource}`;
  if (acq.externalReferrer) return `From ${acq.externalReferrer}`;
  return 'Direct';
}

export function acquisitionBadgeClass(acq: AcquisitionInfo | null | undefined): string {
  if (!acq) return 'badge badge-grey';
  if (acq.kind === 'receipt') return 'badge badge-green';
  if (acq.kind === 'campaign') return 'badge badge-purple';
  if (acq.utmSource || acq.externalReferrer) return 'badge badge-blue';
  return 'badge badge-grey';
}

/** Extract a user-safe error message from an HttpErrorResponse (backend error envelope). */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { error?: { message?: string } } | null;
    if (body && body.error && body.error.message) return body.error.message;
    if (err.status === 0) return 'Cannot reach the server. Check your internet connection and try again.';
    if (err.status === 403) return 'You do not have access to that action.';
    return fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function planDisplay(user: Pick<AdminUser, 'isTrial' | 'effectivePlan' | 'plan'> | null | undefined): {
  label: string;
  badgeClass: string;
} {
  if (!user) return { label: '—', badgeClass: 'badge badge-grey' };
  if (user.isTrial) return { label: 'Pro trial', badgeClass: 'badge badge-amber' };
  return { label: planLabel(user.effectivePlan || user.plan), badgeClass: planBadgeClass(user.effectivePlan || user.plan) };
}
