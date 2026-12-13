import { useQuery } from '@tanstack/react-query'
import { Bell, Building2, ChevronDown, LogOut, Search, ShoppingCart, UserRound } from 'lucide-react'
import { Suspense, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useAuth, useCurrentUser } from '../auth/context'
import { useCarts } from '../catalog/queries'
import { LoadState } from '../components/ui'
import { sumDecimals } from '../lib/decimal'
import { formatMoney } from '../lib/format'
import { DisplayPreferences } from './DisplayPreferences'
import { api } from '../api/client'
import { unwrap } from '../api/problem'
import { canShop, menu } from './navigation'
import { useCompany } from '../settings/company'

/** For the footer's copyright line. Read once: a session does not span New Year often enough to matter. */
const year = new Date().getFullYear()

/**
 * The signed-in layout, after the design: a utility bar (company, language), the header (logo,
 * catalog search, cart, account menu), the menu the user's role allows, the page, and a footer.
 */
export function AppShell() {
  const user = useCurrentUser()
  const { t } = useTranslation()
  const shopper = canShop(user)

  return (
    <div className="shell">
      <div className="topbar">
        <div className="container">
          <span className="topbar-company">
            <Building2 size={15} aria-hidden />
            <strong>{user.company.name}</strong>
            <span>· {t(`companyType.${user.company.type}`)}</span>
          </span>
          <DisplayPreferences />
        </div>
      </div>

      <header className="header">
        <div className="container">
          <Link to="/" className="logo" aria-label={t('shell.home')}>
            Restock
          </Link>
          {shopper && <CatalogSearch />}
          <div className="header-actions">
            {shopper && <CartSummary />}
            <NotificationBell />
            <UserMenu />
          </div>
        </div>
      </header>

      <nav className="tabs" aria-label={t('common.mainMenu')}>
        <div className="container">
          {menu(user, 'tabs').map((item) => (
            <NavLink key={item.path} to={item.path} end={item.path === '/'}>
              {t(`nav.${item.key}`)}
            </NavLink>
          ))}
        </div>
      </nav>

      <main className="shell-main">
        <div className="container">
          {/* Pages loaded on first visit show the loading line meanwhile; the header stays. */}
          <Suspense fallback={<LoadState />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <footer className="footer">
        <div className="container">
          <span>
            <span className="logo">Restock</span>
            {t('shell.footerTagline')}
          </span>
          <span>{t('shell.rights', { year })}</span>
        </div>
      </footer>
    </div>
  )
}

/** Searches the catalog. On the catalog page it keeps the other filters; elsewhere it opens the catalog. */
function CatalogSearch() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const onCatalog = pathname === '/catalog'
  const current = onCatalog ? (params.get('q') ?? '') : ''

  function search(q: string) {
    const next = new URLSearchParams(onCatalog ? params : undefined)
    if (q) next.set('q', q)
    else next.delete('q')
    next.delete('page')   // a new search starts on its first page
    void navigate(`/catalog?${next.toString()}`)
  }

  // Keyed on the URL's query, so the box follows back/forward and the removal of the search chip.
  return <CatalogSearchForm key={current} initial={current} onSearch={search} />
}

function CatalogSearchForm({ initial, onSearch }: { initial: string; onSearch(q: string): void }) {
  const { t } = useTranslation()
  const [text, setText] = useState(initial)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSearch(text.trim())
  }
  return (
    <form role="search" className="header-search" onSubmit={submit}>
      <Search size={18} aria-hidden />
      <input
        type="search"
        className="input"
        aria-label={t('shell.search')}
        placeholder={t('shell.searchPlaceholder')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>
  )
}

/** The number of cart lines and their total, over the carts for every distributor. */
function CartSummary() {
  const { t } = useTranslation()
  const carts = useCarts()
  const lines = carts.data?.reduce((count, cart) => count + cart.lines.length, 0) ?? 0
  // The API totals each cart; adding those totals up is exact (see sumDecimals).
  const total = sumDecimals(carts.data?.map((cart) => cart.total) ?? [])

  return (
    <Link to="/cart" className="cart-summary" aria-label={`${t('shell.cart')}: ${t('shell.cartLines', { count: lines })}, ${formatMoney(total)}`}>
      <span className="cart-summary-icon">
        <ShoppingCart size={24} aria-hidden />
        {lines > 0 && <span className="cart-summary-count">{lines}</span>}
      </span>
      <span className="cart-summary-text">
        <small>{t('shell.cart')}</small>
        <strong>{formatMoney(total)}</strong>
      </span>
    </Link>
  )
}

/**
 * The unread notification count, linking to the notifications. Polled every minute: notifications
 * are written by other users' actions (an order placed, a partnership approved).
 */
function NotificationBell() {
  const { t } = useTranslation()
  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => unwrap(await api.GET('/api/v1/notifications/unread-count')),
    refetchInterval: 60_000,
  })
  const count = unread.data?.count ?? 0
  return (
    <Link to="/notifications" className="cart-summary" aria-label={t('notifications.bell', { count })}>
      <span className="cart-summary-icon">
        <Bell size={22} aria-hidden />
        {count > 0 && <span className="cart-summary-count bell-count">{count > 99 ? '99+' : count}</span>}
      </span>
    </Link>
  )
}

/** The user's name, opening a menu with the settings pages they may open and "sign out". */
/** The company's logo, uploaded on the company page; a generic icon until there is one. */
function UserAvatar() {
  const logoUrl = useCompany().data?.logoUrl
  return <span className="user-avatar">{logoUrl ? <img src={logoUrl} alt="" /> : <UserRound size={20} aria-hidden />}</span>
}

function UserMenu() {
  const user = useCurrentUser()
  const { signOut } = useAuth()
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    // Keyed by the address, so following a link from the menu closes it.
    <details className="user-menu" key={pathname}>
      <summary aria-label={t('shell.account')}>
        <UserAvatar />
        <span className="user-name">
          <strong>
            {user.firstName} {user.lastName}
          </strong>
          <small>{user.email}</small>
        </span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <div className="user-menu-panel">
        {menu(user, 'account').map((item) => (
          <Link key={item.path} to={item.path}>
            {t(`nav.${item.key}`)}
          </Link>
        ))}
        <button type="button" onClick={() => void signOut()}>
          <LogOut size={16} aria-hidden />
          {t('common.signOut')}
        </button>
      </div>
    </details>
  )
}
