# TYLO ONE — CSS Architecture: Audit, Decisions and Roadmap

Status: Phase 0 and Phase 1 complete (December 2026). Phases 2–5 are recommended, not started.
Owner: Frontend architecture. Tooling: `scripts/css-audit/` (see "Regression guard").

---

## 1. Audit findings (before Phase 0)

| Area | Measured | Assessment |
|---|---|---|
| Size | 69 files, 76,251 lines, 10,005 rules, 41,517 declarations | Too large for the product surface. `global.css` alone was 20,979 lines. |
| Dead code | 1,126 rules and 531 extra selectors referenced no class anywhere (frontend, backend templates, runtime libraries or the live DOM). 1 stylesheet was never imported. | ~11% of all CSS was unreachable. |
| `!important` | 2,183 declarations | Structural, not incidental: 1,561 compete with another `!important` or a more specific rule; 518 sit on tag/attribute selectors. Only 6 were provably redundant. |
| Override chains | Top `!important` conflicts: `components/select.css` ⟷ `global.css` (69), `filter-toolbar.css` ⟷ `patches/consistency.css` (52), `campOps.css` ⟷ `filter-toolbar.css` (47), `campOps.css` ⟷ `campOps.theme.css` (47) | Four "patch" layers (`enterprise-polish`, `design-system`, `consistency`, `ui-system`) override earlier files by escalation instead of fixing the source rule. |
| Selector reuse | 114 selectors are defined in 3+ files (`.btn` ×5, `.badge` ×5, `body` ×4) | No single owner per component. |
| Colours | 257 distinct hex values. Palette colours are hard-coded with their light-mode values (`#2563eb` ×144, `#64748b` ×91, `#0f172a` ×66) | These spots ignore dark mode: real dark-mode defects. |
| Typography | 147 distinct `font-size` values (`0.72rem`, `0.75rem`, `0.78rem`, `0.8rem`, `0.8125rem`, `0.82rem`, `11px`, `12px` …) | The type scale exists in `tokens/typography.css` but is mostly bypassed. |
| Shape and depth | 90 `border-radius` values, 190 `box-shadow` values, 42 `z-index` values | Radius, elevation and z-scale tokens exist (`tokens/elevation.css`) but are bypassed. |
| Duplicates | 5 identical repeated rules, 1 dead conflicting declaration | Small; other repeats are intentional fallbacks (`vh` → `dvh`). |
| Tailwind | Installed and configured, but no stylesheet contains `@tailwind`, so nothing is generated | Dead dependency. |
| Lazy CSS | Route-level CSS (`campOps.css`, `homepage.css`, …) is injected when a route first loads | Cascade order depends on navigation history, which is why equal-specificity fixes are fragile. |

## 2. Phase 0 — delivered (no visual change)

Every change below is provably behaviour-preserving, and was verified against a
computed-style snapshot of 39 routes × 4 views (375 / 768 / 1280 px light, 1280 px dark).

| Change | Count |
|---|---|
| Unreachable rules removed | 1,123 |
| Unreachable selectors trimmed from shared rules | 527 |
| Empty `@media` / `@supports` blocks removed | 23 |
| Identical duplicate rules removed (earlier copy; the later one already won) | 5 |
| Dead overridden declaration removed | 1 |
| Unimported stylesheet deleted (`finance/billOfSupply/bill-of-supply.css`) | 1 |
| Literal `#fff` / `#000` → `var(--color-white)` / `var(--color-black)` (same value in every theme) | 261 |
| Literal radii `3/6/8/12px` → `var(--radius-xs/sm/md/lg)` (same value in every theme) | 181 |
| Provably redundant `!important` removed | 6 |
| **Source size** | **1.69 MB → 1.52 MB (−10%), 75,453 → 67,202 lines** |

Verification: computed styles and box geometry of every element were compared
before/after on all 39 routes × 4 views. The final state has **0 differences**
outside known live-data noise (header status dot, timestamps). Production build
and all 731 frontend tests pass.

How "unused" was decided (all must hold): the class appears in no frontend
source, no backend source or template, and no runtime library bundle
(`react-select`, `docx-preview`, …). No prefix of it is built dynamically
(`` `tone-${x}` ``). Its BEM block is not a `classNamePrefix`. And it never
appeared in the live DOM during the snapshot (1,225 classes protected).
Classes inside `:not()`, `:is()` and `:where()` are ignored: an absent class
there makes a selector match *more*, not less (the first pass got this wrong on
`input[type="search"]:not(…)`; the regression guard caught it before release).

## 2b. Phase 1 — delivered (no visual change)

| Change | Detail |
|---|---|
| Layer order declared | `src/styles/layers.css`, imported as the very first line of `src/main.jsx`, so the order is fixed before any component CSS loads (verified: the production bundle starts with the `@layer` statement) |
| Tokens layered | All 7 files in `src/styles/tokens/` are wrapped in `@layer tokens { … }` |
| Tailwind removed | `tailwind.config.js` deleted, plugin removed from `postcss.config.js`, `tailwindcss` uninstalled (49 packages). No stylesheet used `@tailwind`, `@apply` or `theme()`, so it generated nothing |

Why layering the tokens is safe: unlayered CSS now always beats the token layer.
The 36 tokens that are also defined elsewhere are all set on component elements
(`.camp-ops-root`, `.app-sidebar`, `.ilog-dash` …), never on `html`/`:root`,
and a value set on an element always beats the one it inherits, so nothing can
flip. The same holds for `color-scheme`.

Deferred to Phase 2: `foundations/*` (typography base, viewport chrome, focus
rings). These style shared classes such as `.topbar-title`, `.muted`,
`.app-shell` and `.main`, and today they win ties against `global.css` only by
loading after it. Layering them alone would flip those ties, so they move into
`base` together with the component rules they compete with.

## 3. Decisions (ADRs)

**ADR-1 — One cascade, ordered by layers.** Adopt CSS cascade layers:

```css
@layer reset, tokens, base, components, patterns, modules, utilities, overrides;
```

`tokens` hold variables only; `components` own shared primitives (button,
badge, select, table, modal, filter bar); `modules` own feature/page CSS
(Camp One, Finance, Client One …); `overrides` is a short, reviewed list.
Layer order — not file order, specificity or `!important` — decides who wins.
This also removes the lazy-loading order problem, because layer order is fixed
no matter when a stylesheet arrives.
Migration rule: CSS not yet migrated stays unlayered (unlayered beats layered),
so files move into layers one at a time from the bottom up without breaking
anything.

**ADR-2 — One owner per component.** Each shared component (`.btn`, `.badge`,
`.tylo-select`, tables, filter bar, sub-nav) is defined in exactly one file
under `src/styles/components/`. Modules may only adjust a component through
documented custom properties (e.g. `--btn-height`), never by re-declaring it.

**ADR-3 — Tokens are the only source of values.** Colour, type size/weight/line
height, spacing, radius, shadow and z-index come from `src/styles/tokens/`.
Literal values are allowed only for one-off geometry (icon sizes, illustration
coordinates). The type scale is reduced to the tokenised steps; the z-index
scale in `tokens/elevation.css` is the only one.

**ADR-4 — `!important` is reserved.** Allowed only for: utility classes, the
`prefers-reduced-motion` override, print styles, and overriding third-party
inline styles. Everything else is fixed by moving the rule to the right layer.

**ADR-5 — Patch files are retired.** `patches/enterprise-polish.css`,
`design-system.css`, `patches/consistency.css` and `patches/ui-system.css`
exist to override earlier rules. Their rules are merged into the owning
component or module file, and the patch files are deleted. `patches/responsive.css`
is likewise split into each component/module's own `@media` blocks.

**ADR-6 — Every CSS change is regression-checked.** Refactors land only with a
clean computed-style diff (`scripts/css-audit/`), or with every reported
difference listed and approved as intended.

**ADR-7 — Remove dead tooling.** Remove the Tailwind dependency and config, or
adopt it deliberately; it is currently inert and misleading.

## 4. Roadmap

Each phase is one reviewable PR series, verified with the regression guard.

| Phase | Scope | Visible change? | Size |
|---|---|---|---|
| 1. Layers scaffold ✅ | Declare the layer order; move `tokens/*` into the `tokens` layer; remove Tailwind | None | S |
| 2. Component ownership | Move `foundations/*` into `base` together with the components they style (see Phase 1 note); consolidate `.btn`, `.badge`, selects, filter bar, search field, sub-nav, tables, modal into `components/` in the `components` layer; delete their duplicates in `global.css` and the patch files; drop the `!important`s that layering makes unnecessary (expected: most of the 1,561 competing ones in these families) | None intended; diff-verified | L |
| 3. Split `global.css` | Move app shell, header, sidebar, home into `layout/`; move module sections into their feature folders in the `modules` layer; retire the four patch files (ADR-5) | None intended | L |
| 4. Token adoption | Replace hard-coded palette colours with semantic tokens; collapse 147 font sizes onto the type scale, 90 radii / 190 shadows / 42 z-indexes onto their scales | **Yes**: fixes dark-mode spots and small size/spacing inconsistencies. Review screenshots per module. | M |
| 5. Guard rails | Add Stylelint (`declaration-no-important`, `color-no-hex` outside tokens, `selector-max-specificity`, `no-duplicate-selectors`, `selector-max-id: 0`), a CSS size budget in CI, and the regression snapshot as a CI job | None | S |

Recommended order: 1 → 5 (guard rails early, warnings only) → 2 → 3 → 4. Phase 4
is the only one meant to change the look, so it goes last, after the structure
is stable, and gets a design sign-off.

## 5. Risks and mitigations

| Risk | Mitigation |
|---|---|
| States not visible on load (hover, focus, open menus, modals, errors) are not covered by the snapshot | Extend the snapshot with scripted interactions for the main components before Phase 2; review component diffs in the browser |
| Lazy route CSS changes cascade order | Layers (ADR-1) make order deterministic; until then never rely on equal-specificity ordering across files |
| Class names built from data at runtime | The unused-check protects dynamic prefixes and every class seen in the live DOM; keep the snapshot route list current |
| Dark mode visually changes in Phase 4 | Treat it as a product change: screenshots per module, design sign-off |
| Large diffs are hard to review | One component or module per PR, each with its regression-diff output attached |

## 6. Regression guard (how to run)

```bash
# with the dev servers running (frontend :5173, backend :5000)
node scripts/css-audit/snapshot.mjs before     # computed styles of every route × view
# … make CSS changes …
node scripts/css-audit/snapshot.mjs after
node scripts/css-audit/diff.mjs before after --noise before,before2   # optional noise run
node scripts/css-audit/analyze.mjs              # static audit numbers
```

`snapshot.mjs` signs in with the local bootstrap admin from the server `.env`
and drives the installed Chrome headless through Playwright. Snapshots go to
`.css-snapshots/` (git-ignored). Useful options:

- Limit routes: `node scripts/css-audit/snapshot.mjs after /audit,/access-control`
- Another build/port: `APP_URL=http://localhost:5199 node scripts/css-audit/snapshot.mjs before`
- Noise: take two `before` runs and pass `--noise before,before2` to `diff.mjs`
  so live data (timestamps, status dots) is ignored.

Signing in as the same user elsewhere ends the snapshot's session; the script
detects the login page and signs in again, but avoid using that account while a
snapshot runs.

## 7. Design rules for screens

**List tables** use `components/ui/DataTable.jsx`. A screen lists its columns; everything else is fixed:

| Part | Rule |
|---|---|
| Name of the row | 14px semi-bold, at most two lines (`<CellText strong>`) |
| Line under it | 12px, grey (`sub`) |
| Serial and agreement numbers | Monospace (`code`) |
| Other cells | 13px |
| Status | `<CellStatus tone>`; tones are ok, warn, danger, info, neutral. Active or Inactive: `<CellActive>` |
| Empty cell | `-` |
| Alignment | Middle; numbers to add up go right (`align: 'right'`) |
| Actions | Last column, right. One or two as icons, three or more in a "…" menu; a row's main action (`primary`) keeps its icon |

**Buttons and icons** (Camp One keeps its own for now)

- One icon pack: `lucide-react`, default line weight, 16px (14px in small controls, 12px in chips), `aria-hidden`. No text symbols, emoji or hand-drawn icons.
- Row actions: `components/ui/RowActions.jsx`. Close (the corner X): `components/ui/CloseButton.jsx`. Create buttons start with `Plus`.
- One action, one icon: Edit `Pencil`, Delete `Trash2`, View `Eye`, Download `Download`, Approve `Check`, Refuse or Reject `X`, History `History`, Restore `RotateCcw`, Email `Mail`, Send `Send`, Refresh `RefreshCw`.

**Automatic check** (`scripts/design-check/`, part of `npm test`, so it also runs before each deploy).
It counts fixed text sizes, fixed colours, `!important`, hand-built tables, text styles set in
`style={{}}`, symbols used as icons, hand-drawn icons and wrong icons for common actions. Files that had them before are listed in `baseline.json` and may not get more; new
files may have none. `npm run design:check` shows the numbers. After a clean-up run
`npm run design:lower`, which saves the smaller numbers. It never raises them.

Moved to the standard table: Asset One, Document One, Camp One, Sab Theek, Finance One, Master One (all but the Excel import preview).

### Laptop screens

`styles/foundations/compact.css` makes text, controls, gaps and table rows 10% smaller on screens 1024–1439px wide with a mouse or trackpad, so 1366×768 at 100% zoom shows what 1518px does. Home has a matching block in `homepage.css`.

- No screen text is smaller than 11px. `scripts/postcss/min-text-size.js` (in `postcss.config.js`) rewrites any `font-size` below 0.764rem to `max(<size>, 11px)` at build time, and the small text tokens have the same floor (`--text-caption-size`, `--text-label-size`, `--text-body-sm-size`). Printed finance documents and `@media print` are left alone. The dev server reads PostCSS settings only when it starts, so restart it after changing them.
- Size text with the text tokens or `rem`, and gaps and controls with the `--space-*` and `--control-*` tokens. A `px` text size does not shrink.
- Font weights: 400, 500, 600 and 700 only. Inter is loaded in just those four, so any other number is drawn as one of them anyway.
- Screen widths in `@media`: 560, 640, 768, 1024, 1280 (one less for `max-width`), 1440 for laptop mode, 1600 and 1920 for large screens. The design check refuses others.
- Invoices and other printed documents use `px` on purpose: their size must not change with the screen.
- Check new screens at 1366×641 as well as a large screen and a phone.
