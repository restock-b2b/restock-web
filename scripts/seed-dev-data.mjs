#!/usr/bin/env node
/**
 * Fills an empty development API with a small, realistic marketplace, so the frontend has
 * something to show: three distributors with products, prices, stock and brands; a category tree
 * in Georgian and English; and one shop that is a partner of all three.
 *
 * Everything goes through the public API, the way a real client would create it, so the data is
 * valid by construction (the API's own validation and pricing run).
 *
 * Usage, with the API running (from restock_web/):
 *   RESTOCK_ADMIN_EMAIL=… RESTOCK_ADMIN_PASSWORD=… npm run seed
 *   API_URL=http://localhost:8081 … npm run seed      # another stack
 *
 * The admin is the platform administrator from the API's .env (PLATFORM_ADMIN_EMAIL/PASSWORD).
 * Run it once per database: a second run stops at the first registration (the emails exist).
 * Never run it against a database with real data.
 *
 * Sign in afterwards as the shop, shop@vake-market.test, or any distributor (sales@….test),
 * all with the password below. These are local test accounts only.
 */

const api = `${(process.env.API_URL ?? 'http://localhost:8080').replace(/\/$/, '')}/api/v1`
const password = 'Restock-Dev-Pass-1'

const admin = { email: process.env.RESTOCK_ADMIN_EMAIL, password: process.env.RESTOCK_ADMIN_PASSWORD }
if (!admin.email || !admin.password) {
  console.error('Set RESTOCK_ADMIN_EMAIL and RESTOCK_ADMIN_PASSWORD to the platform administrator (see the API .env).')
  process.exit(1)
}

// ------------------------------------------------------------------------------------- the data

/** Top-level categories and their children: [Georgian, English, children]. */
const categoryTree = [
  ['სასურსათო', 'Groceries', [['ყავა და ჩაი', 'Coffee & tea'], ['მაკარონი და ბურღული', 'Pasta & grains'], ['ზეთი და სოუსები', 'Oils & sauces']]],
  ['სასმელები', 'Beverages', [['მინერალური წყალი', 'Mineral water'], ['წვენები და ლიმონათი', 'Juices & lemonade']]],
  ['საყოფაცხოვრებო ქიმია', 'Household chemicals', []],
  ['შეფუთვა და ერთჯერადი ჭურჭელი', 'Packaging & disposables', []],
]

/**
 * Products per distributor: [sku, Georgian name, English name, category (English), brand, unit,
 * units per case, minimum order, price tiers as [from quantity, unit price net of VAT], stock].
 */
const distributors = [
  {
    legalName: 'EuroFoods Georgia LLC', brandName: 'EuroFoods Georgia', taxId: '405900101',
    firstName: 'Giorgi', lastName: 'Beridze', email: 'sales@eurofoods.test', discount: 5, termDays: 30, credit: 10000,
    products: [
      ['LVZ-1092', 'Lavazza Qualità Oro ყავის მარცვალი 1კგ', 'Lavazza Qualità Oro coffee beans 1kg', 'Coffee & tea', 'Lavazza', 'pcs', 6, 6, [[1, '52.00'], [24, '48.50']], 320],
      ['LVZ-2010', 'Lavazza Crema e Aroma ყავის მარცვალი 1კგ', 'Lavazza Crema e Aroma coffee beans 1kg', 'Coffee & tea', 'Lavazza', 'pcs', 6, 6, [[1, '44.00'], [24, '41.00']], 180],
      ['JCB-MN-500', 'Jacobs Monarch ხსნადი ყავა 500გ', 'Jacobs Monarch instant coffee 500g', 'Coffee & tea', 'Jacobs', 'pcs', 12, 12, [[1, '27.50'], [48, '25.90']], 540],
      ['GRF-TEA-100', 'Greenfield შავი ჩაი 100 პაკეტი', 'Greenfield black tea, 100 bags', 'Coffee & tea', 'Greenfield', 'pack', 10, 10, [[1, '11.20']], 260],
      ['BRL-SPG-500', 'Barilla სპაგეტი №5 500გ', 'Barilla spaghetti No. 5 500g', 'Pasta & grains', 'Barilla', 'pcs', 24, 24, [[1, '4.30'], [120, '3.95']], 1200],
      ['BRL-PNN-500', 'Barilla პენე რიგატე 500გ', 'Barilla penne rigate 500g', 'Pasta & grains', 'Barilla', 'pcs', 24, 24, [[1, '4.30'], [120, '3.95']], 0],
      ['OLV-EV-5', 'ზეითუნის ზეთი Extra Virgin 5ლ', 'Extra virgin olive oil 5L', 'Oils & sauces', 'Costa d’Oro', 'pcs', 4, 4, [[1, '118.00']], 64],
    ],
  },
  {
    legalName: 'Kartli Beverages LLC', brandName: 'Kartli Beverages', taxId: '405900102',
    firstName: 'Nino', lastName: 'Kapanadze', email: 'sales@kartli-beverages.test', discount: 3, termDays: 14, credit: 5000,
    products: [
      ['BRJ-050', 'ბორჯომი 0.5ლ მინა', 'Borjomi 0.5L glass', 'Mineral water', 'Borjomi', 'pcs', 12, 12, [[1, '1.95'], [120, '1.85'], [600, '1.78']], 2400],
      ['BRJ-100', 'ბორჯომი 1ლ პლასტმასი', 'Borjomi 1L PET', 'Mineral water', 'Borjomi', 'pcs', 6, 6, [[1, '2.60'], [120, '2.45']], 900],
      ['NBG-050', 'ნაბეღლავი 0.5ლ', 'Nabeghlavi 0.5L', 'Mineral water', 'Nabeghlavi', 'pcs', 12, 12, [[1, '1.70'], [120, '1.60']], 1800],
      ['LGD-TRH-05', 'ლაღიძის ტარხუნა 0.5ლ', 'Lagidze tarragon lemonade 0.5L', 'Juices & lemonade', 'Lagidze Waters', 'pcs', 12, 12, [[1, '2.10']], 640],
      ['NTK-APL-1', 'ნატახტარი ვაშლის წვენი 1ლ', 'Natakhtari apple juice 1L', 'Juices & lemonade', 'Natakhtari', 'pcs', 12, 12, [[1, '3.40'], [96, '3.20']], 410],
    ],
  },
  {
    legalName: 'CleanTech Wholesale LLC', brandName: 'CleanTech Wholesale', taxId: '405900103',
    firstName: 'Levan', lastName: 'Abashidze', email: 'sales@cleantech.test', discount: 0, termDays: 0, credit: 0,
    products: [
      ['CT-DSH-5', 'ჭურჭლის სარეცხი გელი 5ლ', 'Dishwashing gel 5L', 'Household chemicals', 'Fairy', 'pcs', 4, 4, [[1, '24.90']], 210],
      ['CT-FLR-10', 'იატაკის საწმენდი 10ლ', 'Floor cleaner 10L', 'Household chemicals', 'CleanPro', 'pcs', 2, 2, [[1, '38.90'], [20, '36.00']], 95],
      ['CT-GLV-100', 'ნიტრილის ხელთათმანები M, 100ც', 'Nitrile gloves M, 100 pcs', 'Household chemicals', 'CleanPro', 'pack', 10, 10, [[1, '14.50']], 0],
      ['PK-CUP-250', 'ქაღალდის ჭიქა 250მლ (1000ც)', 'Paper cup 250ml (1000 pcs)', 'Packaging & disposables', 'EcoPack', 'case', 1, 1, [[1, '65.00'], [10, '61.00']], 240],
      ['PK-BOX-35', 'ეკო კრაფტ-ყუთი 35×25×15სმ (100ც)', 'Eco kraft box 35×25×15cm (100 pcs)', 'Packaging & disposables', 'EcoPack', 'case', 1, 1, [[1, '74.00']], 310],
      ['PK-A4-5', 'A4 საოფისე ქაღალდი (5 შეკვრა)', 'A4 office paper (5 reams)', 'Packaging & disposables', 'Double A', 'case', 1, 1, [[1, '62.50']], 850],
    ],
  },
]

const shop = {
  legalName: 'Vake Corner Market LLC', brandName: 'Vake Corner Market', taxId: '406900201',
  firstName: 'Tamar', lastName: 'Gelashvili', email: 'shop@vake-market.test',
}

// ------------------------------------------------------------------------------------- the client

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** One API call. Waits and retries when rate limited (sign-in allows 10 a minute per address). */
async function call(method, path, { token, body, expect = [200, 201, 202, 204] } = {}) {
  for (;;) {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Accept-Language': 'ka',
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
    if (!expect.includes(response.status)) {
      throw new Error(`${method} ${path} → ${response.status}\n${text}`)
    }
    return text ? JSON.parse(text) : null
  }
}

const signIn = async (email, pass) => (await call('POST', '/auth/login', { body: { email, password: pass } })).accessToken

async function register(company, companyType) {
  const { firstName, lastName, email, legalName, brandName, taxId } = company
  const registered = await call('POST', '/auth/register', {
    body: { legalName, brandName, taxId, companyType, firstName, lastName, email, password, language: 'ka' },
    expect: [202, 409],
  })
  if (registered.companyId === undefined) {
    throw new Error(`${email} is already registered: this database was seeded before.`)
  }
  return registered.companyId
}

// ------------------------------------------------------------------------------------- the run

const adminToken = await signIn(admin.email, admin.password)

console.log('Categories')
const categoryIds = new Map()
for (const [index, [name, nameEn, children]] of categoryTree.entries()) {
  const parent = await call('POST', '/categories', { token: adminToken, body: { name, nameEn, sortOrder: index } })
  categoryIds.set(nameEn, parent.id)
  for (const [childIndex, [childName, childNameEn]] of children.entries()) {
    const child = await call('POST', '/categories', {
      token: adminToken,
      body: { name: childName, nameEn: childNameEn, parentId: parent.id, sortOrder: childIndex },
    })
    categoryIds.set(childNameEn, child.id)
  }
}

console.log('Shop')
const shopId = await register(shop, 'retailer')
await call('POST', `/admin/companies/${shopId}/approve`, { token: adminToken, body: {} })
const shopToken = await signIn(shop.email, password)
await call('POST', '/addresses', {
  token: shopToken,
  body: { label: 'მაღაზია', line1: 'ჭავჭავაძის გამზ. 37', city: 'თბილისი', contactName: 'თამარ გელაშვილი', isDefault: true },
})

const brandIds = new Map()
for (const distributor of distributors) {
  console.log(distributor.brandName)
  const companyId = await register(distributor, 'distributor')
  await call('POST', `/admin/companies/${companyId}/approve`, { token: adminToken, body: {} })
  const token = await signIn(distributor.email, password)

  const warehouse = await call('POST', '/warehouses', {
    token,
    body: { name: 'მთავარი საწყობი', address: 'წერეთლის გამზ. 116', city: 'თბილისი' },
  })
  const priceList = await call('POST', '/price-lists', { token, body: { name: 'სტანდარტული 2026', isDefault: true } })

  const prices = []
  for (const [sku, name, nameEn, category, brand, unit, unitsPerCase, minOrderQty, tiers, stock] of distributor.products) {
    if (!brandIds.has(brand)) {
      brandIds.set(brand, (await call('POST', '/brands', { token, body: { name: brand } })).id)
    }
    const product = await call('POST', '/products', {
      token,
      body: { sku, name, nameEn, categoryId: categoryIds.get(category), brandId: brandIds.get(brand), unit, unitsPerCase, minOrderQty },
    })
    for (const [minQuantity, unitPrice] of tiers) prices.push({ productId: product.id, minQuantity, unitPrice })
    if (stock > 0) {
      await call('PUT', `/inventory/${warehouse.id}/${product.id}`, {
        token,
        body: { quantityOnHand: stock, reorderLevel: Math.ceil(stock / 10) },
      })
    }
  }
  await call('PUT', `/price-lists/${priceList.id}/items`, { token, body: prices })

  const partnership = await call('POST', '/partnerships', { token: shopToken, body: { distributorId: companyId } })
  await call('POST', `/partnerships/${partnership.id}/approve`, {
    token,
    body: { creditLimit: distributor.credit, paymentTermDays: distributor.termDays, discountPercent: distributor.discount },
  })
}

const productCount = distributors.reduce((sum, d) => sum + d.products.length, 0)
console.log(`Done: ${distributors.length} distributors, ${productCount} products, ${brandIds.size} brands, ${categoryIds.size} categories.`)
console.log(`Sign in as ${shop.email} (the shop) or a distributor's sales@… address; the password is in this script.`)
