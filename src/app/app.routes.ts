import { Routes } from '@angular/router';
import { adminGuard } from './core/admin.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Admin sign in · Receipts.online',
    loadComponent: () => import('./features/login/login').then((m) => m.AdminLoginPage),
  },
  {
    path: '',
    canActivate: [adminGuard],
    loadComponent: () => import('./layouts/shell/shell').then((m) => m.AdminShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        title: 'Overview · Receipts.online Admin',
        loadComponent: () => import('./features/overview/overview').then((m) => m.AdminOverviewPage),
      },
      {
        path: 'analytics',
        title: 'Analytics & advice · Receipts.online Admin',
        loadComponent: () => import('./features/analytics/analytics').then((m) => m.AdminAnalyticsPage),
      },
      {
        path: 'users',
        title: 'Users · Receipts.online Admin',
        loadComponent: () => import('./features/users/users').then((m) => m.AdminUsersPage),
      },
      {
        path: 'users/:id',
        title: 'User · Receipts.online Admin',
        loadComponent: () => import('./features/users/user-detail').then((m) => m.AdminUserDetailPage),
      },
      {
        path: 'invoices',
        title: 'Invoices · Receipts.online Admin',
        loadComponent: () => import('./features/invoices/invoices').then((m) => m.AdminInvoicesPage),
      },
      {
        path: 'invoices/:id',
        title: 'Invoice · Receipts.online Admin',
        loadComponent: () => import('./features/invoices/invoice-detail').then((m) => m.AdminInvoiceDetailPage),
      },
      {
        path: 'billing',
        title: 'Billing & payouts · Receipts.online Admin',
        loadComponent: () => import('./features/billing/billing').then((m) => m.AdminBillingPage),
      },
      {
        path: 'platform',
        title: 'Platform configuration · Receipts.online Admin',
        loadComponent: () => import('./features/platform/platform').then((m) => m.AdminPlatformPage),
      },
      {
        path: 'payments',
        title: 'Payments · Receipts.online Admin',
        loadComponent: () => import('./features/payments/payments').then((m) => m.AdminPaymentsPage),
      },
      {
        path: 'app-installs',
        title: 'App downloads & installs · Receipts.online Admin',
        loadComponent: () => import('./features/app-installs/app-installs').then((m) => m.AdminAppInstallsPage),
      },
      {
        path: 'audit',
        title: 'Audit log · Receipts.online Admin',
        loadComponent: () => import('./features/audit/audit').then((m) => m.AdminAuditPage),
      },
      {
        path: 'system',
        title: 'Webhooks & jobs · Receipts.online Admin',
        loadComponent: () => import('./features/system/system').then((m) => m.AdminSystemPage),
      },
      { path: '**', redirectTo: 'overview' },
    ],
  },
  { path: '**', redirectTo: '' },
];
