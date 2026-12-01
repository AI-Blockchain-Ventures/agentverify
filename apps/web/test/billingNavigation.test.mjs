// Regression test for the production incident on 2026-09-02: the sidebar's "Billing / Plan" item
// and Settings' "Billing / Plan" card both used `<Link href="/pricing">` — a real page navigation
// that took an authenticated user completely out of the dashboard app shell (no Sidebar, no
// authenticated layout at all) just to see their own plan. Fixed by giving Billing its own
// in-app dashboard tab (Billing.tsx), the same treatment Workspace/API/Integrations already have.
//
// This can't be a Playwright e2e test — every dashboard route is auth-gated and this repo's e2e
// suite deliberately never fakes live Firebase credentials (see e2e/README.md) — so it's a static
// source-shape regression guard instead, in the same spirit as check-private-boundary.mjs: it
// reads the real source files and fails if the exact class of regression (an internal "Billing"
// nav entry point silently becoming an external /pricing Link again) is ever reintroduced.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.join(__dirname, '..', 'src')
const read = (relPath) => readFileSync(path.join(srcDir, relPath), 'utf8')

// --- DashboardTab must have a real 'billing' tab, not rely on an external page ---
const types = read('types/index.ts')
assert.match(types, /DashboardTab\s*=[^\n]*'billing'/, "DashboardTab must include 'billing' as an in-app tab")

// --- The dashboard page must actually render a Billing component for that tab ---
const dashboardPage = read('app/dashboard/page.tsx')
assert.match(dashboardPage, /import\s*\{\s*Billing\s*\}\s*from\s*['"]@\/components\/dashboard\/Billing['"]/, 'dashboard/page.tsx must import the Billing tab component')
assert.match(dashboardPage, /tab === 'billing'\s*&&\s*<Billing/, "dashboard/page.tsx must render <Billing /> when tab === 'billing'")

// --- Billing.tsx itself must exist and use the real Stripe portal helper for its explicit
// "Manage billing" action (the one deliberate external redirect this feature is allowed to make) ---
const billingComponent = read('components/dashboard/Billing.tsx')
assert.match(billingComponent, /openBillingPortal/, 'Billing.tsx must use the real Stripe Customer Portal helper for its explicit Manage billing action')

// --- Sidebar's persistent "Billing / Plan" item must be an in-app tab switch, never a Link to
// the public marketing page (the exact regression that broke the app shell in production) ---
// Since the 2026-12 menu simplification the item is "Billing", defined in lib/dashboardNav.ts and
// rendered by the same in-app button as every other menu item.
const sidebar = read('components/layout/Sidebar.tsx')
const navSource = read('lib/dashboardNav.ts')
assert.match(navSource, /NAV_FOOTER[\s\S]*\{ id: 'billing', label: 'Billing' \}/, 'Billing must be a menu item in NAV_FOOTER')
assert.match(sidebar, /\{NAV_FOOTER\.map\(item\)\}/, 'the sidebar renders the footer items with the shared item button')
assert.match(sidebar, /<button key=\{it\.id\} onClick=\{\(\) => onChange\(it\.id\)\}/, "every menu item, Billing included, is an in-app onChange(...) button, not a link away")
assert.ok(!/href=["']\/pricing["']/.test(sidebar), 'Sidebar must never link to /pricing again')

// --- Mobile nav drawer must offer the same in-app billing tab (parity with desktop) ---
const mobileNav = read('components/layout/MobileNav.tsx')
// It builds its menu from the same NAV_SECTIONS + NAV_FOOTER as the desktop sidebar (Billing is in NAV_FOOTER).
assert.match(mobileNav, /\{ label: 'Account', items: NAV_FOOTER \}/, 'MobileNavDrawer must include NAV_FOOTER (which has Billing) so mobile has the same in-app destination as desktop')
assert.match(mobileNav, /onClick=\{\(\) => \{ onChange\(item\.id\); onClose\(\) \}\}/, 'phone menu items switch tabs in the app')

// --- Settings no longer repeats links to other pages (2026-12: Billing is its own menu item). It must
// still never send a signed-in person out to the public /pricing page. ---
const settings = read('components/dashboard/Settings.tsx')
assert.ok(!/href=["']\/pricing["']/.test(settings), 'Settings must never link out to /pricing')
assert.ok(!/tab:\s*'(workspace|billing|api|integrations)'\s*as const/.test(settings), 'Settings must not repeat links to pages that are already in the menu')

console.log('billingNavigation.test.mjs: all assertions passed')
