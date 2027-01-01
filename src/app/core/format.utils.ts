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

/** Human label for who issued a receipt/invoice (internal admin value). */
export function teamRoleLabel(role: string | null | undefined): string {
  switch (role) {
    case 'receptionist':
      return 'Receptionist';
    case 'owner':
      return 'Owner';
    default:
      return role || '—';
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

/** Human label for a PWA install platform bucket. */
export function appPlatformLabel(platform: string | null | undefined): string {
  switch (platform) {
    case 'android':
      return 'Android';
    case 'ios':
      return 'iPhone / iPad';
    case 'desktop-chromium':
      return 'Desktop Chrome / Edge';
    case 'macos-safari':
      return 'macOS Safari';
    case 'desktop-other':
      return 'Other desktop browsers';
    default:
      return 'Unknown';
  }
}

/** Human label for a tracked app download/install event. */
export function appEventLabel(event: string | null | undefined): string {
  switch (event) {
    case 'download_click':
      return 'Download click';
    case 'guide_open':
      return 'Install guide opened';
    case 'prompt_accepted':
      return 'Install prompt accepted';
    case 'prompt_dismissed':
      return 'Install prompt dismissed';
    case 'installed':
      return 'App installed';
    case 'standalone_launch':
      return 'App launched (installed)';
    default:
      return event || 'Event';
  }
}

export function appEventBadgeClass(event: string | null | undefined): string {
  switch (event) {
    case 'installed':
    case 'prompt_accepted':
      return 'badge badge-green';
    case 'standalone_launch':
      return 'badge badge-blue';
    case 'download_click':
      return 'badge badge-purple';
    case 'guide_open':
      return 'badge badge-amber';
    default:
      return 'badge badge-grey';
  }
}

export function appSourceLabel(source: string | null | undefined): string {
  switch (source) {
    case 'topbar':
      return 'Top bar';
    case 'hero':
      return 'Landing hero';
    case 'banner':
      return 'Install banner';
    case 'band':
      return 'Landing app section';
    case 'account':
      return 'Account page';
    case 'guide':
      return 'Install guide';
    case 'app_launch':
      return 'App launch';
    default:
      return 'Unknown';
  }
}

/** Format a 0-100 rate value stored as a number (e.g. 62.5 → "62.5%"), or — when null. */
export function formatRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(Number(rate))) return '—';
  return `${Number(rate).toFixed(1).replace(/\.0$/, '')}%`;
}

/** Extract a user-safe error message from an HttpErrorResponse (backend error envelope). */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { error?: { message?: string; fix?: string; retry_after?: number } } | null;
    if (body && body.error && body.error.message) {
      let message = body.error.message;
      if (typeof body.error.retry_after === 'number' && body.error.retry_after > 0) {
        message += ` Try again in ${body.error.retry_after}s.`;
      } else if (body.error.fix) {
        message += ` ${body.error.fix}`;
      }
      return message;
    }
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
