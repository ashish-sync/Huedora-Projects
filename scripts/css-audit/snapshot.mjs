// Computed-style regression snapshot for the TYLO One frontend.
// Usage: node snapshot.mjs <outName> [routeFilter]
// Signs in with the local admin from the server .env, visits each route at each
// viewport/theme, and records computed styles + rounded box of every element.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(FE, 'package.json'));
const { chromium } = require('playwright');

const OUT_DIR = process.env.SNAPSHOT_DIR || path.join(FE, '.css-snapshots');
fs.mkdirSync(OUT_DIR, { recursive: true });
const outName = process.argv[2] || 'baseline';
const routeFilter = process.argv[3] || '';
const BASE = process.env.APP_URL || 'http://localhost:5173';
const API = process.env.API_URL || 'http://localhost:5000/api/v1';

const env = Object.fromEntries(
  fs.readFileSync(process.env.SERVER_ENV || path.resolve(FE, '../Huedora-Projects-Server/.env'), 'utf8')
    .split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);

export const ROUTES = [
  '/', '/dashboard', '/asset-one', '/asset-one/balance', '/asset-one/masters', '/document-one',
  '/verification-one', '/sab-theek', '/camp-one/manage', '/camp-one/manage/new', '/camp-one/monitoring',
  '/camp-one/recovery', '/camp-one/operations', '/camp-one/dashboard', '/camp-one/import',
  '/camp-one/chargesheet', '/camp-one/payout', '/camp-one/communications', '/camp-one/client-masters',
  '/camp-one/client-masters/new', '/camp-one/users', '/client-one/hub', '/request-one', '/master-one',
  '/movement-one', '/finance-one/billing', '/finance-one/billing/invoice', '/finance-one/organisation',
  '/finance-one/payouts', '/finance-one/vendor-bills', '/finance-one/generate', '/finance-one/expenses',
  '/access-control', '/imports', '/audit', '/whatsapp-centre', '/notifications', '/email-centre', '/privacy', '/support',
];
const PUBLIC_ROUTES = new Set(['/privacy', '/support']);
const VIEWS = [
  { w: 375, h: 812, theme: 'light' },
  { w: 768, h: 1024, theme: 'light' },
  { w: 1280, h: 800, theme: 'light' },
  { w: 1280, h: 800, theme: 'dark' },
];
const PROPS = [
  'display', 'position', 'top', 'left', 'float', 'z-index', 'box-sizing',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'color', 'background-color', 'background-image', 'opacity', 'visibility',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-bottom-style', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-bottom-right-radius', 'box-shadow', 'outline-style',
  'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform',
  'text-align', 'text-decoration-line', 'white-space', 'text-overflow', 'overflow-x', 'overflow-y',
  'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'flex-grow', 'flex-shrink', 'flex-basis',
  'gap', 'row-gap', 'column-gap', 'grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end',
  'min-width', 'max-width', 'min-height', 'max-height', 'transform', 'cursor', 'pointer-events', 'object-fit', 'content',
];

function collect(props) {
  const strings = [];
  const index = new Map();
  const intern = (s) => {
    let i = index.get(s);
    if (i === undefined) { i = strings.length; strings.push(s); index.set(s, i); }
    return i;
  };
  const keyOf = (el) => {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      const p = n.parentElement;
      const i = p ? Array.prototype.indexOf.call(p.children, n) : 0;
      parts.push(`${n.tagName.toLowerCase()}${i}`);
    }
    return parts.reverse().join('/');
  };
  const rows = [];
  const all = [document.documentElement, ...document.querySelectorAll('body *')];
  for (const el of all) {
    if (el.closest('script,style,svg defs,noscript')) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const vals = props.map((p) => cs.getPropertyValue(p));
    const before = getComputedStyle(el, '::before').getPropertyValue('content');
    const after = getComputedStyle(el, '::after').getPropertyValue('content');
    const box = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(',');
    const cls = typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '');
    rows.push([intern(keyOf(el)), intern(`${el.tagName.toLowerCase()}.${cls.trim().split(/\s+/).join('.')}`), intern(vals.join('\u0001')), intern(box), intern(`${before}\u0001${after}`)]);
  }
  return { strings, rows };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true });
const ctxBase = await browser.newContext();
const login = await ctxBase.request.post(`${API}/auth/login`, {
  data: { email: env.BOOTSTRAP_ADMIN_EMAIL, password: env.BOOTSTRAP_ADMIN_PASSWORD },
});
const token = (await login.json())?.data?.accessToken;
if (!token) throw new Error(`login failed: ${login.status()}`);
const state = await ctxBase.storageState();
await ctxBase.close();

const result = {};
const filters = routeFilter ? routeFilter.split(',') : [];
const routes = ROUTES.filter((r) => !filters.length || filters.includes(r));
for (const view of VIEWS) {
  const ctx = await browser.newContext({ viewport: { width: view.w, height: view.h }, storageState: state, reducedMotion: 'reduce' });
  await ctx.addInitScript(([t, theme]) => {
    localStorage.setItem('tylo_one_access', t);
    localStorage.setItem('tylo-one-theme', theme);
    // Freeze the clock-driven text (greetings, "x min ago") between runs.
    const fixed = new Date('2026-12-13T10:00:00+05:30').getTime();
    const RealDate = Date;
    // eslint-disable-next-line no-global-assign
    Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
  }, [token, view.theme]);
  const page = await ctx.newPage();
  await page.addStyleTag({ content: '' }).catch(() => {});
  for (const route of routes) {
    const key = `${route}@${view.w}${view.theme === 'dark' ? '-dark' : ''}`;
    try {
      // Another sign-in as the same user ends this session; detect the login
      // page (or a half-rendered shell) and sign in again before capturing.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await page.goto(BASE + route, { waitUntil: 'load', timeout: 30000 });
        await page.waitForTimeout(2500);
        const ok = PUBLIC_ROUTES.has(route) || await page.evaluate(() => Boolean(document.querySelector('.app-sidebar')) && !document.querySelector('[class*="lamp-login"]'));
        if (ok) break;
        const fresh = await page.context().request.post(`${API}/auth/login`, {
          data: { email: env.BOOTSTRAP_ADMIN_EMAIL, password: env.BOOTSTRAP_ADMIN_PASSWORD },
        });
        const t = (await fresh.json())?.data?.accessToken;
        if (t) await page.evaluate((tok) => localStorage.setItem('tylo_one_access', tok), t);
        process.stdout.write('r');
      }
      await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}' });
      await page.waitForTimeout(200);
      result[key] = await page.evaluate(collect, PROPS);
      process.stdout.write(`.`);
    } catch (err) {
      result[key] = { error: String(err.message || err) };
      process.stdout.write(`x(${key})`);
    }
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT_DIR, `${outName}.json`), JSON.stringify({ props: PROPS, pages: result }));
console.log(`\nwrote ${outName}.json (${Object.keys(result).length} pages)`);
