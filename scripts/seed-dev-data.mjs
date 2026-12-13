#!/usr/bin/env node
/**
 * Fills a development or test API with a realistic marketplace for demos: a category tree in
 * Georgian and English; four distributors with brands, products, price tiers, warehouses, stock
 * and staff; three shops with addresses and partnerships; and a few dozen orders spread over every
 * state of their life (placed, confirmed, preparing, shipped, delivered, paid in full or in part,
 * rejected, cancelled), with payments, waybills and the notifications they trigger. A pending
 * registration and a pending partnership request give the admin and a distributor something to
 * approve.
 *
 * Everything goes through the public API, the way a real client would create it, so the data is
 * valid by construction: the API's own validation, pricing, stock reservation, credit checks and
 * notifications all run.
 *
 * Safe to run again. Every step first looks for what it would create (categories by English name,
 * companies by tax ID, products by SKU, staff by email, partnerships by distributor) and reuses
 * it, so a second run only adds what is missing. Orders are added for a shop and distributor pair
 * only while that pair has fewer than three orders, so re-runs do not keep piling up orders.
 *
 * Usage, with the API running (from restock_web/; Node 18 or newer, no packages needed):
 *   RESTOCK_ADMIN_EMAIL=… RESTOCK_ADMIN_PASSWORD=… npm run seed
 *
 * On a shared test server (any API_URL that is not localhost) two more things are required, so a
 * typo cannot seed the wrong server with a password published in this file:
 *   API_URL=https://staging.example.ge RESTOCK_SEED_PASSWORD=… RESTOCK_ADMIN_EMAIL=… \
 *     RESTOCK_ADMIN_PASSWORD=… npm run seed -- --yes
 *
 * - RESTOCK_ADMIN_*: the platform administrator from the API's .env (PLATFORM_ADMIN_EMAIL/PASSWORD).
 * - RESTOCK_SEED_PASSWORD: the password of every account the script creates. Locally it defaults
 *   to the one below; these are test accounts only.
 * - Never run it against production: it creates companies, orders and payments that look real.
 *
 * Waybills need the RS.ge simulator (Integrations:UseSimulators, on in Development). The script
 * checks for it and skips waybills when the server talks to the real RS.ge or to nothing.
 * Accounts use the reserved .test domain, so any emails the API sends for them go nowhere.
 * Everything is dated at the moment the script runs: the API sets dates itself, so reports show
 * all of the activity on one day.
 *
 * Sign in afterwards as a shop (shop@vake-market.test, …) or a distributor (sales@….test).
 */

const args = new Set(process.argv.slice(2))
const baseUrl = (process.env.API_URL ?? 'http://localhost:8080').replace(/\/$/, '')
const api = `${baseUrl}/api/v1`
const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseUrl).hostname)

const admin = { email: process.env.RESTOCK_ADMIN_EMAIL, password: process.env.RESTOCK_ADMIN_PASSWORD }
if (!admin.email || !admin.password) {
  fail('Set RESTOCK_ADMIN_EMAIL and RESTOCK_ADMIN_PASSWORD to the platform administrator (see the API .env).')
}
const password = process.env.RESTOCK_SEED_PASSWORD ?? (isLocal ? 'Restock-Dev-Pass-1' : undefined)
if (!password) fail(`${baseUrl} is not local: set RESTOCK_SEED_PASSWORD to the password for the seeded accounts.`)
if (!isLocal && !args.has('--yes')) {
  fail(`This would add demo companies and orders to ${baseUrl}. Run again with --yes if that is a test server, never production.`)
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

// ------------------------------------------------------------------------------------- the data

/** Top-level categories and their children: [Georgian, English, children]. */
const categoryTree = [
  ['სასურსათო', 'Groceries', [
    ['ყავა და ჩაი', 'Coffee & tea'], ['მაკარონი და ბურღული', 'Pasta & grains'],
    ['ზეთი და სოუსები', 'Oils & sauces'], ['რძის ნაწარმი', 'Dairy'],
  ]],
  ['სასმელები', 'Beverages', [['მინერალური წყალი', 'Mineral water'], ['წვენები და ლიმონათი', 'Juices & lemonade']]],
  ['საყოფაცხოვრებო ქიმია', 'Household chemicals', []],
  ['შეფუთვა და ერთჯერადი ჭურჭელი', 'Packaging & disposables', []],
]

/**
 * Distributors. Products are [sku, Georgian name, English name, category (English), brand, unit,
 * units per case, minimum order, price tiers as [from quantity, unit price net of VAT], stock].
 * Terms are what each shop gets on approval: credit limit, payment days, discount percent.
 */
const distributors = [
  {
    legalName: 'EuroFoods Georgia LLC', brandName: 'EuroFoods Georgia', taxId: '405900101', phone: '+995 32 220 10 10',
    legalAddress: 'თბილისი, წერეთლის გამზ. 116', city: 'თბილისი',
    firstName: 'Giorgi', lastName: 'Beridze', email: 'sales@eurofoods.test',
    terms: { creditLimit: '25000.00', paymentTermDays: 30, discountPercent: '5' },
    staff: { firstName: 'Mariam', lastName: 'Chkheidze', email: 'orders@eurofoods.test', role: 'distributor_manager' },
    products: [
      ['LVZ-1092', 'Lavazza Qualità Oro ყავის მარცვალი 1კგ', 'Lavazza Qualità Oro coffee beans 1kg', 'Coffee & tea', 'Lavazza', 'pcs', 6, 6, [[1, '52.00'], [24, '48.50']], 320],
      ['LVZ-2010', 'Lavazza Crema e Aroma ყავის მარცვალი 1კგ', 'Lavazza Crema e Aroma coffee beans 1kg', 'Coffee & tea', 'Lavazza', 'pcs', 6, 6, [[1, '44.00'], [24, '41.00']], 180],
      ['JCB-MN-500', 'Jacobs Monarch ხსნადი ყავა 500გ', 'Jacobs Monarch instant coffee 500g', 'Coffee & tea', 'Jacobs', 'pcs', 12, 12, [[1, '27.50'], [48, '25.90']], 540],
      ['JCB-3IN1-24', 'Jacobs 3in1 ყავა 24 ჯოხი', 'Jacobs 3in1 coffee, 24 sticks', 'Coffee & tea', 'Jacobs', 'pack', 10, 10, [[1, '9.80']], 400],
      ['GRF-TEA-100', 'Greenfield შავი ჩაი 100 პაკეტი', 'Greenfield black tea, 100 bags', 'Coffee & tea', 'Greenfield', 'pack', 10, 10, [[1, '11.20']], 260],
      ['GRF-GRN-25', 'Greenfield მწვანე ჩაი 25 პაკეტი', 'Greenfield green tea, 25 bags', 'Coffee & tea', 'Greenfield', 'pack', 20, 20, [[1, '3.90']], 600],
      ['BRL-SPG-500', 'Barilla სპაგეტი №5 500გ', 'Barilla spaghetti No. 5 500g', 'Pasta & grains', 'Barilla', 'pcs', 24, 24, [[1, '4.30'], [120, '3.95']], 1200],
      ['BRL-PNN-500', 'Barilla პენე რიგატე 500გ', 'Barilla penne rigate 500g', 'Pasta & grains', 'Barilla', 'pcs', 24, 24, [[1, '4.30'], [120, '3.95']], 0],
      ['BRL-FUS-500', 'Barilla ფუზილი 500გ', 'Barilla fusilli 500g', 'Pasta & grains', 'Barilla', 'pcs', 24, 24, [[1, '4.30'], [120, '3.95']], 720],
      ['RIC-BAS-1', 'ბასმატი ბრინჯი 1კგ', 'Basmati rice 1kg', 'Pasta & grains', 'Golden Grain', 'pcs', 10, 10, [[1, '6.90'], [100, '6.40']], 500],
      ['OLV-EV-5', 'ზეითუნის ზეთი Extra Virgin 5ლ', 'Extra virgin olive oil 5L', 'Oils & sauces', 'Costa d’Oro', 'pcs', 4, 4, [[1, '118.00']], 64],
      ['SNF-OIL-1', 'მზესუმზირის ზეთი 1ლ', 'Sunflower oil 1L', 'Oils & sauces', 'Oleina', 'pcs', 12, 12, [[1, '5.60'], [120, '5.25']], 960],
      ['KCH-HNZ-500', 'Heinz კეტჩუპი 500გ', 'Heinz tomato ketchup 500g', 'Oils & sauces', 'Heinz', 'pcs', 12, 12, [[1, '6.80']], 300],
    ],
  },
  {
    legalName: 'Kartli Beverages LLC', brandName: 'Kartli Beverages', taxId: '405900102', phone: '+995 32 224 20 20',
    legalAddress: 'გორი, სტალინის გამზ. 12', city: 'გორი',
    firstName: 'Nino', lastName: 'Kapanadze', email: 'sales@kartli-beverages.test',
    terms: { creditLimit: '15000.00', paymentTermDays: 14, discountPercent: '3' },
    staff: { firstName: 'Luka', lastName: 'Maisuradze', email: 'warehouse@kartli-beverages.test', role: 'distributor_manager' },
    products: [
      ['BRJ-050', 'ბორჯომი 0.5ლ მინა', 'Borjomi 0.5L glass', 'Mineral water', 'Borjomi', 'pcs', 12, 12, [[1, '1.95'], [120, '1.85'], [600, '1.78']], 2400],
      ['BRJ-100', 'ბორჯომი 1ლ პლასტმასი', 'Borjomi 1L PET', 'Mineral water', 'Borjomi', 'pcs', 6, 6, [[1, '2.60'], [120, '2.45']], 900],
      ['NBG-050', 'ნაბეღლავი 0.5ლ', 'Nabeghlavi 0.5L', 'Mineral water', 'Nabeghlavi', 'pcs', 12, 12, [[1, '1.70'], [120, '1.60']], 1800],
      ['NBG-150', 'ნაბეღლავი 1.5ლ', 'Nabeghlavi 1.5L', 'Mineral water', 'Nabeghlavi', 'pcs', 6, 6, [[1, '2.30'], [120, '2.15']], 1100],
      ['SNO-050', 'სნო 0.5ლ', 'Sno spring water 0.5L', 'Mineral water', 'Sno', 'pcs', 12, 12, [[1, '1.10']], 2000],
      ['LGD-TRH-05', 'ლაღიძის ტარხუნა 0.5ლ', 'Lagidze tarragon lemonade 0.5L', 'Juices & lemonade', 'Lagidze Waters', 'pcs', 12, 12, [[1, '2.10']], 640],
      ['LGD-PER-05', 'ლაღიძის მსხალი 0.5ლ', 'Lagidze pear lemonade 0.5L', 'Juices & lemonade', 'Lagidze Waters', 'pcs', 12, 12, [[1, '2.10']], 520],
      ['NTK-APL-1', 'ნატახტარი ვაშლის წვენი 1ლ', 'Natakhtari apple juice 1L', 'Juices & lemonade', 'Natakhtari', 'pcs', 12, 12, [[1, '3.40'], [96, '3.20']], 410],
      ['NTK-ORG-1', 'ნატახტარი ფორთოხლის წვენი 1ლ', 'Natakhtari orange juice 1L', 'Juices & lemonade', 'Natakhtari', 'pcs', 12, 12, [[1, '3.60'], [96, '3.35']], 380],
    ],
  },
  {
    legalName: 'CleanTech Wholesale LLC', brandName: 'CleanTech Wholesale', taxId: '405900103', phone: '+995 32 230 30 30',
    legalAddress: 'თბილისი, აღმაშენებლის ხეივანი 154', city: 'თბილისი',
    firstName: 'Levan', lastName: 'Abashidze', email: 'sales@cleantech.test',
    // Cash on delivery: no payment term, so no credit check.
    terms: { creditLimit: '0', paymentTermDays: 0, discountPercent: '0' },
    products: [
      ['CT-DSH-5', 'ჭურჭლის სარეცხი გელი 5ლ', 'Dishwashing gel 5L', 'Household chemicals', 'Fairy', 'pcs', 4, 4, [[1, '24.90']], 210],
      ['CT-FLR-10', 'იატაკის საწმენდი 10ლ', 'Floor cleaner 10L', 'Household chemicals', 'CleanPro', 'pcs', 2, 2, [[1, '38.90'], [20, '36.00']], 95],
      ['CT-GLV-100', 'ნიტრილის ხელთათმანები M, 100ც', 'Nitrile gloves M, 100 pcs', 'Household chemicals', 'CleanPro', 'pack', 10, 10, [[1, '14.50']], 0],
      ['CT-BLC-1', 'მათეთრებელი 1ლ', 'Bleach 1L', 'Household chemicals', 'Domestos', 'pcs', 12, 12, [[1, '4.90']], 480],
      ['PK-CUP-250', 'ქაღალდის ჭიქა 250მლ (1000ც)', 'Paper cup 250ml (1000 pcs)', 'Packaging & disposables', 'EcoPack', 'case', 1, 1, [[1, '65.00'], [10, '61.00']], 240],
      ['PK-BOX-35', 'ეკო კრაფტ-ყუთი 35×25×15სმ (100ც)', 'Eco kraft box 35×25×15cm (100 pcs)', 'Packaging & disposables', 'EcoPack', 'case', 1, 1, [[1, '74.00']], 310],
      ['PK-BAG-M', 'ქაღალდის პარკი M (500ც)', 'Paper bag M (500 pcs)', 'Packaging & disposables', 'EcoPack', 'case', 1, 1, [[1, '58.00']], 150],
      ['PK-A4-5', 'A4 საოფისე ქაღალდი (5 შეკვრა)', 'A4 office paper (5 reams)', 'Packaging & disposables', 'Double A', 'case', 1, 1, [[1, '62.50']], 850],
    ],
  },
  {
    legalName: 'Mtis Dairy LLC', brandName: 'Mtis Dairy', taxId: '405900104', phone: '+995 431 25 40 40',
    legalAddress: 'ქუთაისი, ჭავჭავაძის ქ. 50', city: 'ქუთაისი',
    firstName: 'Ketevan', lastName: 'Lomidze', email: 'sales@mtis-dairy.test',
    terms: { creditLimit: '8000.00', paymentTermDays: 7, discountPercent: '0' },
    products: [
      ['MD-MLK-1', 'რძე 3.2% 1ლ', 'Milk 3.2% 1L', 'Dairy', 'Sante', 'pcs', 12, 12, [[1, '3.95'], [120, '3.70']], 800],
      ['MD-MTS-500', 'მაწონი 4% 500გ', 'Matsoni 4% 500g', 'Dairy', 'Sante', 'pcs', 12, 12, [[1, '2.85']], 600],
      ['MD-BTR-200', 'კარაქი 82.5% 200გ', 'Butter 82.5% 200g', 'Dairy', 'Soplis', 'pcs', 20, 20, [[1, '7.40'], [100, '6.95']], 400],
      ['MD-IMR-1', 'იმერული ყველი 1კგ', 'Imeruli cheese 1kg', 'Dairy', 'Soplis', 'kg', 1, 5, [[1, '16.50'], [50, '15.20']], 300],
      ['MD-SLG-1', 'სულგუნი 1კგ', 'Sulguni cheese 1kg', 'Dairy', 'Soplis', 'kg', 1, 5, [[1, '18.90'], [50, '17.60']], 250],
    ],
  },
]

/** Shops, each with its addresses and the distributors it works with (by tax ID). */
const shops = [
  {
    legalName: 'Vake Corner Market LLC', brandName: 'Vake Corner Market', taxId: '406900201', phone: '+995 32 225 11 22',
    legalAddress: 'თბილისი, ჭავჭავაძის გამზ. 37',
    firstName: 'Tamar', lastName: 'Gelashvili', email: 'shop@vake-market.test',
    staff: { firstName: 'Davit', lastName: 'Tsiklauri', email: 'buyer@vake-market.test', role: 'retailer_buyer' },
    addresses: [
      { label: 'მაღაზია', line1: 'ჭავჭავაძის გამზ. 37', city: 'თბილისი', contactName: 'თამარ გელაშვილი', contactPhone: '+995 555 12 34 56', isDefault: true },
      { label: 'საწყობი', line1: 'ბახტრიონის ქ. 22', city: 'თბილისი', contactName: 'დავით წიკლაური', contactPhone: '+995 555 65 43 21', isDefault: false },
    ],
    partners: { '405900101': 'approved', '405900102': 'approved', '405900103': 'approved', '405900104': 'approved' },
  },
  {
    legalName: 'Saburtalo Mini Market LLC', brandName: 'Saburtalo Mini Market', taxId: '406900202', phone: '+995 32 238 44 55',
    legalAddress: 'თბილისი, ვაჟა-ფშაველას გამზ. 71',
    firstName: 'Irakli', lastName: 'Japaridze', email: 'shop@saburtalo-market.test',
    addresses: [
      { label: 'მაღაზია', line1: 'ვაჟა-ფშაველას გამზ. 71', city: 'თბილისი', contactName: 'ირაკლი ჯაფარიძე', contactPhone: '+995 555 22 33 44', isDefault: true },
    ],
    partners: { '405900101': 'approved', '405900102': 'approved', '405900103': 'approved' },
  },
  {
    legalName: 'Batumi Fresh Store LLC', brandName: 'Batumi Fresh', taxId: '406900203', phone: '+995 422 27 66 77',
    legalAddress: 'ბათუმი, რუსთაველის ქ. 18',
    firstName: 'Salome', lastName: 'Khalvashi', email: 'shop@batumi-fresh.test',
    addresses: [
      { label: 'მაღაზია', line1: 'რუსთაველის ქ. 18', city: 'ბათუმი', contactName: 'სალომე ხალვაში', contactPhone: '+995 555 77 88 99', isDefault: true },
    ],
    // CleanTech is left pending, so that distributor has a request to approve.
    partners: { '405900101': 'approved', '405900102': 'approved', '405900103': 'pending' },
  },
]

/** A registration the platform admin has not reviewed yet. */
const pendingRegistration = {
  legalName: 'Kakheti Farm Products LLC', brandName: 'Kakheti Farm', taxId: '405900105', companyType: 'distributor',
  firstName: 'Zurab', lastName: 'Natroshvili', email: 'info@kakheti-farm.test',
}

/**
 * The life each seeded order is taken through, one list per shop and distributor pair. They
 * rotate across pairs so every state shows up for every distributor.
 */
const orderPlans = [
  ['paid', 'paid', 'partlyPaid', 'delivered', 'shipped', 'confirmed', 'placed', 'rejected'],
  ['paid', 'delivered', 'partlyPaid', 'preparing', 'placed', 'placed', 'cancelled'],
  ['paid', 'paid', 'delivered', 'shipped', 'preparing', 'confirmed', 'placed'],
]

const notes = {
  customer: ['გთხოვთ, მოიტანოთ დილის 10 საათამდე.', 'შესასვლელი ეზოდან.', 'დარეკეთ მიტანამდე 30 წუთით ადრე.', null, null],
  rejected: 'სამწუხაროდ, ამ რაოდენობის მარაგი ამჟამად არ გვაქვს.',
  cancelled: 'შეკვეთა შეცდომით გავაკეთეთ, ხელახლა შევუკვეთავთ.',
}
const drivers = [
  { driverName: 'გიორგი მამულაშვილი', driverTaxId: '01001000101', carNumber: 'AA-101-BB' },
  { driverName: 'ლევან კვარაცხელია', driverTaxId: '01001000102', carNumber: 'TB-202-GE' },
]

// ------------------------------------------------------------------------------------- the client

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Same numbers on every run, so two seeded servers look alike. */
const random = (() => {
  let state = 20261213
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
})()
const pick = (items) => items[Math.floor(random() * items.length)]

/**
 * A signed-in user. Access tokens last 15 minutes and a full run can take longer (sign-in is
 * rate limited), so a 401 signs in again once and repeats the call.
 */
class Session {
  constructor(email, pass) {
    this.email = email
    this.pass = pass
  }

  async signIn() {
    this.token = (await request('POST', '/auth/login', { body: { email: this.email, password: this.pass } })).accessToken
    return this
  }

  async call(method, path, options = {}) {
    try {
      return await request(method, path, { ...options, token: this.token })
    } catch (error) {
      if (error.status !== 401) throw error
      await this.signIn()
      return request(method, path, { ...options, token: this.token })
    }
  }
}

class ApiError extends Error {
  constructor(method, path, status, text) {
    super(`${method} ${path} → ${status}\n${text}`)
    this.status = status
    try { this.problem = JSON.parse(text) } catch { this.problem = {} }
  }
}

/** One API call. Waits and retries when rate limited (sign-in allows 10 a minute per address). */
async function request(method, path, { token, body, headers = {}, expect = [200, 201, 202, 204] } = {}) {
  for (;;) {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Accept-Language': 'ka',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (response.status === 429) {
      const wait = Number(response.headers.get('Retry-After') ?? 60)
      console.log(`  rate limited; waiting ${wait}s`)
      await sleep(wait * 1000)
      continue
    }
    const text = await response.text()
    if (!expect.includes(response.status)) throw new ApiError(method, path, response.status, text)
    return text ? JSON.parse(text) : null
  }
}

const query = (params) => `?${new URLSearchParams(params)}`

/** Halves a money string exactly ("101.25" → "50.62"), in tetri so no float rounding creeps in. */
function half(amount) {
  const [lari, tetri = ''] = amount.split('.')
  const cents = BigInt(lari) * 100n + BigInt(tetri.padEnd(2, '0').slice(0, 2))
  const halfCents = cents / 2n
  return `${halfCents / 100n}.${String(halfCents % 100n).padStart(2, '0')}`
}

const isoDate = (daysFromNow) => new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10)

// ------------------------------------------------------------------------------------- the steps

const counts = { companies: 0, products: 0, staff: 0, orders: 0, payments: 0, waybills: 0 }

/** Creates every category that is missing and returns their ids by English name. */
async function ensureCategories(adminSession) {
  const ids = new Map()
  const walk = (nodes) => nodes.forEach((n) => { ids.set(n.nameEn, n.id); walk(n.children) })
  walk(await adminSession.call('GET', '/categories?includeInactive=true'))

  for (const [index, [name, nameEn, children]] of categoryTree.entries()) {
    if (!ids.has(nameEn)) ids.set(nameEn, (await adminSession.call('POST', '/categories', { body: { name, nameEn, sortOrder: index } })).id)
    for (const [childIndex, [childName, childNameEn]] of children.entries()) {
      if (ids.has(childNameEn)) continue
      const child = await adminSession.call('POST', '/categories', {
        body: { name: childName, nameEn: childNameEn, parentId: ids.get(nameEn), sortOrder: childIndex },
      })
      ids.set(childNameEn, child.id)
    }
  }
  return ids
}

/** Finds a company by tax ID in the admin list (searching matches the tax ID). */
async function findCompany(adminSession, taxId) {
  const page = await adminSession.call('GET', `/admin/companies${query({ q: taxId, pageSize: 20 })}`)
  return page.items.find((c) => c.taxId === taxId)
}

/**
 * Registers the company unless its tax ID is taken, approves it if asked, and signs its first
 * user in. Returns the company id and session.
 */
async function ensureCompany(adminSession, company, companyType, { approve = true } = {}) {
  let existing = await findCompany(adminSession, company.taxId)
  if (!existing) {
    const { legalName, brandName, taxId, firstName, lastName, email, phone } = company
    await request('POST', '/auth/register', {
      body: { legalName, brandName, taxId, companyType, companyPhone: phone, firstName, lastName, email, password, language: 'ka' },
      expect: [202],
    })
    counts.companies++
    existing = await findCompany(adminSession, company.taxId)
  }
  if (!approve) return { id: existing.id }
  if (existing.status === 'pending') await adminSession.call('POST', `/admin/companies/${existing.id}/approve`, { body: {} })

  const session = await new Session(company.email, password).signIn().catch((error) => {
    fail(`Cannot sign in as ${company.email} (${error.status}). It exists with another password: set RESTOCK_SEED_PASSWORD to that one.`)
  })
  await fillProfile(session, company)
  return { id: existing.id, session }
}

/** Fills in the profile fields registration does not ask for, leaving any already set alone. */
async function fillProfile(session, company) {
  const current = await session.call('GET', '/companies/me')
  if (current.legalAddress && current.email) return
  await session.call('PUT', '/companies/me', {
    body: {
      legalName: current.legalName,
      brandName: current.brandName,
      email: current.email ?? company.email,
      phone: current.phone ?? company.phone,
      legalAddress: current.legalAddress ?? company.legalAddress,
      bankAccount: current.bankAccount,
      logoUrl: current.logoUrl,
      vatPayer: current.vatPayer ?? true,
    },
  })
}

/** Invites a colleague (left in the "invited" state: the emailed link is never opened). */
async function ensureStaff(session, member) {
  if (!member) return
  const staff = await session.call('GET', '/users')
  if (staff.some((s) => s.email.toLowerCase() === member.email)) return
  const { firstName, lastName, email, role } = member
  await session.call('POST', '/users', { body: { firstName, lastName, email, roles: [role] } })
  counts.staff++
}

const brandIds = new Map()

/** The distributor's warehouse, price list, products, prices and stock. Returns products by SKU. */
async function ensureCatalog(session, distributor, categoryIds) {
  const warehouses = await session.call('GET', '/warehouses')
  const warehouse = warehouses[0] ?? await session.call('POST', '/warehouses', {
    body: { name: 'მთავარი საწყობი', address: distributor.legalAddress, city: distributor.city },
  })
  const priceLists = await session.call('GET', '/price-lists')
  const priceList = priceLists.find((p) => p.isDefault) ??
    await session.call('POST', '/price-lists', { body: { name: 'სტანდარტული 2026', isDefault: true } })

  const existing = new Map((await session.call('GET', `/products${query({ pageSize: 200 })}`)).items.map((p) => [p.sku, p]))
  const products = new Map()
  const prices = []
  for (const [sku, name, nameEn, category, brand, unit, unitsPerCase, minOrderQty, tiers, stock] of distributor.products) {
    let product = existing.get(sku)
    if (!product) {
      if (!brandIds.has(brand)) {
        const found = (await session.call('GET', `/brands${query({ q: brand })}`)).find((b) => b.name === brand)
        brandIds.set(brand, found?.id ?? (await session.call('POST', '/brands', { body: { name: brand } })).id)
      }
      product = await session.call('POST', '/products', {
        body: { sku, name, nameEn, categoryId: categoryIds.get(category), brandId: brandIds.get(brand), unit, unitsPerCase, minOrderQty },
      })
      counts.products++
      // Stock only for new products: re-setting it later could drop below what orders reserved.
      if (stock > 0) {
        await session.call('PUT', `/inventory/${warehouse.id}/${product.id}`, {
          body: { quantityOnHand: stock, reorderLevel: Math.ceil(stock / 10) },
        })
      }
    }
    products.set(sku, { id: product.id, minOrderQty, stock })
    for (const [minQuantity, unitPrice] of tiers) prices.push({ productId: product.id, minQuantity, unitPrice })
  }
  await session.call('PUT', `/price-lists/${priceList.id}/items`, { body: prices })
  return { warehouse, products }
}

/** Requests the partnership unless one exists, then approves it with the distributor's terms. */
async function ensurePartnership(shopSession, distributor, wanted) {
  const mine = await shopSession.call('GET', `/partnerships${query({ pageSize: 200 })}`)
  let partnership = mine.items.find((p) => p.distributor.id === distributor.id)
  if (!partnership) {
    partnership = await shopSession.call('POST', '/partnerships', {
      body: { distributorId: distributor.id, note: 'გვსურს თქვენთან თანამშრომლობა.' },
    })
  }
  if (wanted !== 'approved') return partnership
  const terms = distributor.data.terms
  if (partnership.status === 'pending') {
    return distributor.session.call('POST', `/partnerships/${partnership.id}/approve`, { body: terms })
  }
  if (partnership.status === 'approved') {
    return distributor.session.call('PUT', `/partnerships/${partnership.id}/terms`, { body: terms })
  }
  return partnership
}

/**
 * Connects the distributor to RS.ge if the server runs the simulators, which is checked by testing
 * a throwaway ERP connection: only the simulator accepts it. Returns whether waybills can be issued.
 */
async function ensureRsGe(session) {
  const connections = await session.call('GET', '/integrations')
  // One connection per provider is allowed, so probe with one the company does not use.
  const provider = ['other', 'optimo', 'fina'].find((p) => !connections.some((c) => c.provider === p))
  const probe = provider && await session.call('POST', '/integrations', {
    body: { provider, credentials: { username: 'seed-check', password: 'seed-check' }, isActive: false },
  }).catch(() => null)
  let simulated = false
  if (probe) {
    const test = await session.call('POST', `/integrations/${probe.id}/test`, { body: {} }).catch(() => null)
    simulated = test?.ok === true
    await session.call('DELETE', `/integrations/${probe.id}`)
  }
  if (!simulated) return false
  if (!connections.some((c) => c.provider === 'rs_ge')) {
    await session.call('POST', '/integrations', {
      body: { provider: 'rs_ge', credentials: { serviceUser: 'demo-service', servicePassword: 'demo-service' }, isActive: true },
    })
  }
  return true
}

/** Places one order from a few of the distributor's products and takes it to the planned state. */
async function placeOrder(shop, distributor, plan, waybills) {
  const shopSession = shop.session
  const seller = distributor.session
  await shopSession.call('DELETE', `/carts/${distributor.id}`, { expect: [204, 404] })

  const inStock = [...distributor.products.values()].filter((p) => p.stock > 0)
  const lines = new Set()
  const lineCount = 1 + Math.floor(random() * 3)
  while (lines.size < Math.min(lineCount, inStock.length)) lines.add(pick(inStock))
  for (const product of lines) {
    const quantity = product.minOrderQty * (1 + Math.floor(random() * 3))
    await shopSession.call('POST', `/carts/${distributor.id}/items`, { body: { productId: product.id, quantity: String(quantity) } })
  }

  let order
  try {
    order = await shopSession.call('POST', `/carts/${distributor.id}/checkout`, {
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { deliveryAddressId: pick(shop.addresses).id, requestedDeliveryDate: isoDate(2 + Math.floor(random() * 5)), note: pick(notes.customer) },
    })
  } catch (error) {
    // Stock or credit ran out on a re-run: skip this order rather than stop the whole seed.
    if (error.status !== 409) throw error
    console.log(`  skipped an order: ${error.problem.title ?? error.problem.detail ?? 'conflict'}`)
    await shopSession.call('DELETE', `/carts/${distributor.id}`, { expect: [204, 404] })
    return
  }
  counts.orders++
  const path = `/orders/${order.id}`

  if (plan === 'placed') return
  if (plan === 'rejected') return void (await seller.call('POST', `${path}/reject`, { body: { note: notes.rejected } }))
  if (plan === 'cancelled') return void (await shopSession.call('POST', `${path}/cancel`, { body: { note: notes.cancelled } }))

  await seller.call('POST', `${path}/confirm`, { body: { note: null } })
  if (plan === 'confirmed') return
  await seller.call('POST', `${path}/status`, { body: { status: 'preparing' } })
  if (plan === 'preparing') return

  let waybill
  if (waybills) {
    waybill = await seller.call('POST', `${path}/waybill`, {
      body: { ...pick(drivers), transportCost: '0.00', comment: `შეკვეთა ${order.orderNumber}` },
    })
    await seller.call('POST', `/waybills/${waybill.id}/activate`, { body: {} })
    counts.waybills++
  }
  await seller.call('POST', `${path}/status`, { body: { status: 'shipped' } })
  if (plan === 'shipped') return
  order = await seller.call('POST', `${path}/status`, { body: { status: 'delivered' } })
  if (waybill) await seller.call('POST', `/waybills/${waybill.id}/close`, { body: {} })
  if (plan === 'delivered') return

  const amount = plan === 'partlyPaid' ? half(order.balanceDue) : order.balanceDue
  await seller.call('POST', `${path}/payments`, {
    body: {
      amount,
      method: pick(['bank_transfer', 'bank_transfer', 'cash', 'card']),
      reference: `TRX-${order.orderNumber}`,
      note: plan === 'partlyPaid' ? 'ნაწილობრივი გადახდა' : null,
    },
  })
  counts.payments++
}

// ------------------------------------------------------------------------------------- the run

console.log(`Seeding ${baseUrl}`)
const adminSession = await new Session(admin.email, admin.password).signIn()

console.log('Categories')
const categoryIds = await ensureCategories(adminSession)

const sellers = new Map()
for (const data of distributors) {
  console.log(data.brandName)
  const { id, session } = await ensureCompany(adminSession, data, 'distributor')
  const { products } = await ensureCatalog(session, data, categoryIds)
  await ensureStaff(session, data.staff)
  const waybills = await ensureRsGe(session)
  sellers.set(data.taxId, { id, session, data, products, waybills })
}

console.log('Pending registration')
await ensureCompany(adminSession, pendingRegistration, pendingRegistration.companyType, { approve: false })

let planIndex = 0
for (const data of shops) {
  console.log(data.brandName)
  const { session } = await ensureCompany(adminSession, data, 'retailer')
  await ensureStaff(session, data.staff)

  let addresses = await session.call('GET', '/addresses')
  for (const address of data.addresses) {
    if (!addresses.some((a) => a.line1 === address.line1)) await session.call('POST', '/addresses', { body: address })
  }
  addresses = await session.call('GET', '/addresses')
  const shop = { session, addresses }

  const placed = (await session.call('GET', `/orders${query({ role: 'buyer', pageSize: 200 })}`)).items
  for (const [taxId, wanted] of Object.entries(data.partners)) {
    const distributor = sellers.get(taxId)
    await ensurePartnership(session, distributor, wanted)
    if (wanted !== 'approved') continue

    const plan = orderPlans[planIndex++ % orderPlans.length]
    if (placed.filter((o) => o.distributor.id === distributor.id).length >= 3) continue
    console.log(`  orders with ${distributor.data.brandName}`)
    for (const step of plan) await placeOrder(shop, distributor, step, distributor.waybills)
  }
}

console.log(
  `Done. Added ${counts.companies} companies, ${counts.products} products, ${counts.staff} invited staff, ` +
  `${counts.orders} orders, ${counts.payments} payments, ${counts.waybills} waybills.`,
)
if (![...sellers.values()].some((s) => s.waybills)) console.log('No RS.ge simulator on this server, so no waybills were issued.')
console.log('Sign in as a shop (shop@….test) or a distributor (sales@….test) with the seed password.')
