import { lazy } from 'react'

/**
 * Pages that are seldom opened, or only by distributors, administrators or new visitors, are loaded
 * when first opened, so the first page appears sooner and a shop never downloads the seller pages.
 */
export const CompaniesPage = lazy(() => import('../admin/CompaniesPage').then((m) => ({ default: m.CompaniesPage })))
export const PartnersPage = lazy(() => import('../partners/PartnersPage').then((m) => ({ default: m.PartnersPage })))
export const RegisterPage = lazy(() => import('../pages/RegisterPage').then((m) => ({ default: m.RegisterPage })))
export const InventoryPage = lazy(() => import('../seller/InventoryPage').then((m) => ({ default: m.InventoryPage })))
export const PriceListsPage = lazy(() => import('../seller/PriceListsPage').then((m) => ({ default: m.PriceListsPage })))
export const ProductFormPage = lazy(() => import('../seller/ProductFormPage').then((m) => ({ default: m.ProductFormPage })))
export const ProductsPage = lazy(() => import('../seller/ProductsPage').then((m) => ({ default: m.ProductsPage })))
export const WaybillsPage = lazy(() => import('../seller/WaybillsPage').then((m) => ({ default: m.WaybillsPage })))
export const NotificationsPage = lazy(() => import('../platform/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))
export const AccountPage = lazy(() => import('../settings/AccountPage').then((m) => ({ default: m.AccountPage })))
export const CompanyPage = lazy(() => import('../settings/CompanyPage').then((m) => ({ default: m.CompanyPage })))
export const StaffPage = lazy(() => import('../settings/StaffPage').then((m) => ({ default: m.StaffPage })))
export const IntegrationsPage = lazy(() => import('../settings/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })))
export const AuditPage = lazy(() => import('../settings/AuditPage').then((m) => ({ default: m.AuditPage })))
export const ReportsPage = lazy(() => import('../reports/ReportsPage').then((m) => ({ default: m.ReportsPage })))
export const AcceptInvitationPage = lazy(() => import('../pages/TokenPages').then((m) => ({ default: m.AcceptInvitationPage })))
export const ResetPasswordPage = lazy(() => import('../pages/TokenPages').then((m) => ({ default: m.ResetPasswordPage })))
export const ForgotPasswordPage = lazy(() => import('../pages/TokenPages').then((m) => ({ default: m.ForgotPasswordPage })))
export const VerifyEmailPage = lazy(() => import('../pages/TokenPages').then((m) => ({ default: m.VerifyEmailPage })))
