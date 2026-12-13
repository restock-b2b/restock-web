# Restock web

The React frontend for the Restock API, which lives in its own repository (restock-api, checked
out next to this one as `../restock_api`). Built with Vite, React 19, TypeScript (strict), React Router,
TanStack Query, and a typed API client generated from the API's OpenAPI document.

**Status:** every role has its pages, styled after the designer's screenshots (see Design):

- **everyone:** sign-in, registration, forgot/reset password, accepting an invitation, email
  confirmation (the pages behind the links the API emails), orders and order detail with the
  actions the API allows;
- **shops:** home page, catalog with filters, product detail with an exact price quote, cart and
  checkout, partnership requests;
- **distributors:** products (list and form), inventory and warehouses, price lists, partners
  (approve with terms, change terms, suspend), RS.ge waybills, payments recorded on the order;
- **platform administrator:** companies (approve, reject, suspend, reactivate);
- **everyone, in the account menu:** my account (language, password, signed-in devices), company
  profile and logo, delivery addresses (shops), staff and roles, integrations (RS.ge and ERP
  connections, test, sync and its runs), audit log; notifications behind the bell in the header;
- **home pages:** the shop's storefront, the distributor's dashboard, the administrator's
  approval queue; **reports:** turnover per day or month, best products, receivables by age.

## Run it

```powershell
docker compose up -d          # in ../restock_api: the API on http://localhost:8080
npm install                   # in this repository
npm run dev                   # http://localhost:5173
```

An empty development database shows an empty catalog. To fill it with demo data, run (with the
API's platform administrator):

```powershell
$env:RESTOCK_ADMIN_EMAIL = "…"; $env:RESTOCK_ADMIN_PASSWORD = "…"   # PLATFORM_ADMIN_* in ../restock_api/.env
npm run seed
```

It creates, through the API, so the data is valid by construction:

- a category tree in Georgian and English;
- four distributors with brands, about 35 products, price tiers, stock, a warehouse and an
  invited colleague;
- three shops with addresses and partnerships (one partnership left pending);
- about 65 orders in every state (placed, confirmed, preparing, shipped, delivered, paid in full or
  in part, rejected, cancelled), with payments, waybills and the notifications they trigger;
- a registration waiting for the admin's approval.

It is safe to run again: it reuses what exists and only adds what is missing. Waybills are issued
only when the API runs the RS.ge simulator.

The API stamps every step with the current time, so all seeded orders start on the day of the run.
To spread them over the past three months (open orders in the last week, finished ones further
back), run `scripts/spread-seed-dates.sql` against the API's database afterwards:

```powershell
Get-Content scripts/spread-seed-dates.sql | docker exec -i restock-postgres-1 psql -U postgres -d restock -v ON_ERROR_STOP=1
```

It moves the orders together with their status history, payments, waybills, notifications and audit
entries, and recomputes due dates, so some unpaid orders become overdue. It only touches orders
between companies with `.test` accounts, and running it again gives the same dates.

Sign in as a shop (`shop@vake-market.test`, `shop@saburtalo-market.test`, `shop@batumi-fresh.test`)
or a distributor (`sales@eurofoods.test`, `sales@kartli-beverages.test`, `sales@cleantech.test`,
`sales@mtis-dairy.test`). Locally the shared test password is the default in
`scripts/seed-dev-data.mjs`.

On a shared test server, never production, the script also needs its own password for the seeded
accounts and an explicit `--yes`, so a mistyped URL cannot seed the wrong server:

```powershell
$env:API_URL = "https://staging.…"; $env:RESTOCK_SEED_PASSWORD = "…"
npm run seed -- --yes
```

The dev server forwards `/api` and `/health` to the API, so the browser sees one origin: no CORS,
and the refresh-token cookie (`Path=/api`, `SameSite=Strict`) works as in production. To use the
demo stack and its ready-made companies instead, copy `.env.example` to `.env.local` and set
`VITE_API_PROXY_TARGET=http://localhost:8081` (accounts in the API repository's
`demo/restock-demo.http`).

### In Docker

```powershell
docker compose up -d --build        # http://localhost:5080; start the API stack first
```

The `Dockerfile` builds the app with Node and serves it with nginx (non-root, about 55 MB).
nginx also forwards `/api` and `/health` to the API and `/storage` (read-only) to the image store,
so the browser again sees one origin. The
container joins the API stack's Docker network and reaches the API as `api`. To run it next to
the API demo stack instead, on port 5081:

```powershell
$env:API_NETWORK = "restock-demo_default"; $env:WEB_PORT = "5081"
docker compose -p restock-web-demo up -d --build
```

Outside compose, point nginx elsewhere with `API_UPSTREAM` (default `http://api:8080`) and
`STORAGE_UPSTREAM` (default `http://rustfs:9000`). Locally the API sees every request as coming from
nginx, so its per-IP sign-in limit (10 a minute) is shared by everyone using that container; on a
server the API trusts the forwarded client address instead. Running on a server is described in
the API repository's `deploy/README.md`.

`.github/workflows/ci-cd.yml` lints, tests and builds every push and pull request. A push to
`master` that passes is built into an image, pushed to GitHub's registry and deployed to the server,
which runs it with `deploy/docker-compose.prod.yml` (the deployed image, loopback port only).

| Command | Does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and production build into `dist/` |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` | Lint (oxlint) |
| `npm run api:types` | Regenerate `src/api/schema.ts` from the running API's OpenAPI document |
| `npm run seed` | Fill a development or test API with demo data; safe to re-run (see above) |

On Windows, run `npm test` from PowerShell or cmd, not Git Bash. Git Bash spells the drive `D:`
instead of `d:`, so Vitest loads itself twice and every suite fails with "Cannot read
properties of undefined (reading 'config')".

## How it fits together

```
nginx/        default.conf.template: the container's nginx config
src/
  api/        schema.ts (generated), client.ts (typed client), session.ts (tokens), problem.ts (errors)
  auth/       AuthProvider (sign-in state), context.ts (useAuth, useCurrentUser)
  app/        router, AppShell (header, search, cart, menu, footer), navigation.ts (pages and who sees them)
  catalog/    CatalogPage, its filters (kept in the address), ProductCard, ProductPage, queries.ts
  cart/       CartPage: lines, totals and checkout, one cart per distributor
  orders/     OrderPage (detail and actions), status badge colors
  seller/     the distributor's pages: products, product form, inventory, price lists, waybills
  partners/   PartnersPage: requests (shops) and approvals with terms (distributors)
  admin/      CompaniesPage: moderation by the platform administrator
  settings/   account, company and addresses, staff, integrations, audit log
  reports/    ReportsPage, the distributor and administrator dashboards
  platform/   NotificationsPage, and the link each notification leads to
  components/ ui.tsx: PageHeader, StatusBadge, Dialog, FormError, LoadState, Pagination
  pages/      home, sign-in, registration, orders list, not found
  i18n/       ka.ts (Georgian, the source of truth), en.ts (English), index.ts (setup, errorMessage)
  lib/        format.ts (money, quantities, dates), decimal.ts (exact sums), paging.ts, localized.ts
  styles/     base.css (design tokens), components, shell, catalog, home
scripts/      seed-dev-data.mjs: demo data for development and test servers;
              spread-seed-dates.sql: spreads the demo orders over three months
```

- **Typed API calls.** `api.GET('/api/v1/orders', { params: { query: { page } } })` is checked
  against `schema.ts`: a wrong path, parameter or field is a compile error. After an API change,
  run `npm run api:types` with the API running and commit the regenerated file; the compiler
  then points at every call site that needs updating.
- **Errors.** Wrap calls in `unwrap(...)`: it returns the data or throws `ApiError`, whose `code`
  is the API's stable error code (`order.insufficient_stock`). Branch on `code`, never on `title`.
- **Sessions.** The access token is kept in memory only; the refresh token is an HttpOnly cookie.
  `Session` adds the token to every call and, on 401, refreshes once and resends the request.
  Simultaneous 401s share one refresh, and a 409 from another tab refreshing at the same moment
  is retried. A reload restores the session from the cookie. If the session was revoked (signed
  out everywhere, password changed, company suspended), the user lands on the sign-in page.
- **Data loading.** Use TanStack Query with a key that contains every input of the call
  (`['orders', { page, pageSize }]`), as in `OrdersPage`. 4xx errors are not retried.
- **Money.** The API sends money and quantities as decimal strings. Display them with
  `formatMoney` (amounts), `formatUnitPrice` (unit prices, which may have four decimals) and
  `formatQuantity`; never compute prices, discounts or VAT in the browser. The one sum the browser
  makes, the header's total over several carts, adds the API's totals exactly with `sumDecimals`.
- **Filters in the address.** The catalog keeps its filters, sort and page in the address
  (`/catalog?category=…&stock=1&page=2`), so back/forward undo a filter and a view can be shared.
  `catalog/filters.ts` reads and writes it; anything but a page change goes back to page 1.
- **Checkout** sends an `Idempotency-Key`. The key stays the same when the request may not have
  reached the API (a network error), so pressing the button again cannot place a second order.
- **Menu and access.** `navigation.ts` lists the pages with the permission and company type each
  needs; the menu shows only what the user may open, and `router.tsx` guards every route,
  detail pages included, with its menu entry's rule (others get "page not found"). The API
  enforces the same rules; the frontend only avoids dead ends.
- **Actions come from the API.** The order page offers exactly the order's `availableActions`;
  status tables that mirror server rules (waybill and company steps) name the service they copy.
- **Distributor, admin and settings pages load on first use** (`app/lazyPages.ts`), so shops
  never download the seller pages.
- **Uploads** (product images, company logo) go through `lib/upload.ts`, which sends the file as
  the `multipart/form-data` field `file` the API expects.
- **Enum labels.** `orderStatus` and `paymentStatus` in the translations map every API enum
  value. They are typed against the generated enums, so a new value in the API is a compile
  error here, not a raw code on screen.

## Languages

The interface is in Georgian (default) and English, with i18next. The user picks the language in
the header or on the sign-in page; the choice is kept in `localStorage` and sets `<html lang>`.

- **All UI text goes through `t('…')`.** Never write text in a component. Add the key to
  `src/i18n/ka.ts` first, then to `en.ts`. `en.ts` is typed as the Georgian shape, so a missing
  or misspelled key is a compile error, and `t()` only accepts keys that exist.
- **API errors:** `errorMessage(error)` shows the translation of the API's stable error code,
  nested as the code reads (`auth.invalid_credentials` → `errors.auth.invalid_credentials`).
  A code without a translation falls back to a generic message. Add entries as pages need them.
- **Numbers and dates** follow the language (`ka-GE` or `en-GB`); dates always show Georgian time.
- **Data in both languages** comes from the API: products have `name` and `nameEn`. Show
  `nameEn` in English when it is set, `name` otherwise.
- **The language is saved on the account** (`PUT /auth/me/language`), and the API writes the
  user's emails and notifications in it. At sign-in and on reload the app switches to the
  account's language, so the choice follows the user across devices; a language picked on the
  sign-in page just before signing in wins and is saved (`languageAfterSignIn`). Every call also
  sends `Accept-Language`, which the API uses to pick the language of a new registration.
- **Categories** have `name` and `nameEn` (both required); product rows carry `category` and
  `categoryEn`. Show the English one when the interface is in English.
- `src/i18n/i18n.test.ts` checks that both languages have the same keys, no empty text, and the
  same `{{placeholders}}`.

## Design

The look follows the designer's screenshots of the home and catalog pages: a green B2B theme,
Inter for Latin text and Noto Sans Georgian for Georgian (bundled with the app), and lucide icons.
Every color, radius and shadow is a CSS variable in `src/styles/base.css`; the Figma file's named
styles will replace those values. A dark theme redefines the same variables under
`[data-theme='dark']`: it follows the device's setting until the user picks one with the sun/moon
button in the top bar (remembered per device, `src/theme/theme.ts`). Never write a color into a
component or stylesheet directly; add a variable with a value for both themes. Where the design shows something the API does not have, the page
shows the real thing or leaves it out:

- the hero's marketing figures are the shop's own (partner distributors, products, payment days);
- the promotion banner shows the shop's terms with the distributor it filtered on;
- category, distributor and brand filters choose one value each, since the API filters on one;
- price-range and minimum-order filters, per-category counts, favourites and the list view are not
  built yet: the API has no support for them.

## Conventions

- UI text is Georgian and English (see Languages); code, comments and commit messages are English.
- Every exported function, type and component gets a doc comment that says why, not what.
- New behavior gets a test (`*.test.ts` next to the file).

Georgian number and date formatting comes from the browser's locale data. The preview pane in the
Claude desktop app lacks it and falls back to English; Chrome, Edge and Firefox have it.
