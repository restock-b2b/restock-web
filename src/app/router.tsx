import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { CartPage } from '../cart/CartPage'
import { LoadState } from '../components/ui'
import { CatalogPage } from '../catalog/CatalogPage'
import { ProductPage } from '../catalog/ProductPage'
import { OrderPage } from '../orders/OrderPage'
import { HomePage } from '../pages/HomePage'
import { LoginPage } from '../pages/LoginPage'
import { OrdersPage } from '../pages/OrdersPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { AppShell } from './AppShell'
import {
  AcceptInvitationPage,
  AccountPage,
  AuditPage,
  CompaniesPage,
  CompanyPage,
  ForgotPasswordPage,
  IntegrationsPage,
  NotificationsPage,
  ReportsPage,
  StaffPage,
  VerifyEmailPage,
  InventoryPage,
  PartnersPage,
  PriceListsPage,
  ProductFormPage,
  ProductsPage,
  RegisterPage,
  ResetPasswordPage,
  WaybillsPage,
} from './lazyPages'
import { navItem, type NavItem } from './navigation'
import { RequirePage } from './RequirePage'
import { RequireAuth } from './RequireAuth'

/** A route that opens only for users the menu entry `key` is meant for. */
function page(path: string, key: NavItem['key'], element: ReactNode): RouteObject {
  return { path, element: <RequirePage item={navItem(key)}>{element}</RequirePage> }
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  // Signed-out pages: registration, and the pages behind the links the API emails.
  ...(
    [
      ['/register', <RegisterPage key="register" />],
      ['/accept-invitation', <AcceptInvitationPage key="accept" />],
      ['/reset-password', <ResetPasswordPage key="reset" />],
      ['/forgot-password', <ForgotPasswordPage key="forgot" />],
      ['/verify-email', <VerifyEmailPage key="verify" />],
    ] as const
  ).map(([path, element]) => ({ path, element: <Suspense fallback={<LoadState />}>{element}</Suspense> })),
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          page('/', 'home', <HomePage />),
          page('/catalog', 'catalog', <CatalogPage />),
          page('/catalog/:id', 'catalog', <ProductPage />),
          page('/cart', 'cart', <CartPage />),
          page('/orders', 'orders', <OrdersPage />),
          page('/orders/:id', 'orders', <OrderPage />),
          page('/products', 'products', <ProductsPage />),
          page('/products/new', 'products', <ProductFormPage />),
          page('/products/:id', 'products', <ProductFormPage />),
          page('/inventory', 'inventory', <InventoryPage />),
          page('/price-lists', 'priceLists', <PriceListsPage />),
          page('/waybills', 'waybills', <WaybillsPage />),
          page('/partners', 'partners', <PartnersPage />),
          page('/admin/companies', 'companies', <CompaniesPage />),
          page('/reports', 'reports', <ReportsPage />),
          page('/notifications', 'notifications', <NotificationsPage />),
          page('/account', 'account', <AccountPage />),
          page('/company', 'company', <CompanyPage />),
          page('/staff', 'staff', <StaffPage />),
          page('/integrations', 'integrations', <IntegrationsPage />),
          page('/audit', 'audit', <AuditPage />),
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
