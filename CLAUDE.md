# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

React + Vite flow diagram app (`@xyflow/react`). JavaScript only, no TypeScript. No test suite.

- Dev server: `npm run dev`
- Lint: `npm run lint` (ESLint flat config in `eslint.config.js`)
- Build: `npm run build`

## Architecture

Diagram structure lives in `src/data/roadmapData.js` — the `SECTIONS` array (section metadata only, items start empty). Dynamic data comes pre-parsed from the workapp backend (`SHEETS_API` in `src/lib/api.js`). Layout is computed in `src/lib/computeLayout.js`. Node components are in `src/components/nodes/`.

**Screens / routing** (`react-router-dom` v7, `HashRouter` — GitHub Pages serves static files and old `#/tiempo` links must keep working). Routes are declared in `App.jsx`:

| URL | Component | Notes |
|---|---|---|
| `#/` | `HomePage.jsx` | AS IS / TO BE cards; fetches `/tabs` only to show the flow count |
| `#/as-is` | `FlowsPage.jsx` | The diagram screen: tab bar + canvas + side panel |
| `#/unificados` | `FlowsPage.jsx` (`view="unificados"`) | Same screen, tab bar filtered by `VIEWS` — for a dedicated second monitor |
| `#/to-be` | `FlowsPage.jsx` (`scope="to-be"`) | Same screen, tabs of the TO BE spreadsheet |
| `#/tiempo` | `TimelinePage.jsx` | Static data, the ONLY route that does not require the access key |
| anything else | redirect to `#/` | |

The access key lives in `App.jsx` and gates every route except `#/tiempo` (`conClave` helper renders `KeyGate.jsx` instead of the page). A 401 from any fetch calls `invalidateKey()`, which clears `localStorage` and sends the user back to the key screen.

Navigating between `#/as-is` and `#/unificados` remounts `FlowsPage`, so the per-tab cache is rebuilt (it re-fetches the first visible tab). Node positions survive — those live in `localStorage`.

**Data flow:**
1. `FlowsPage` mounts → fetches `{SHEETS_API}/tabs` → every sheet tab starting with `Flujo` in the whitelisted spreadsheets becomes a UI tab automatically (`loadTabs`/`buildTab` in `FlowsPage.jsx`)
2. Per-tab fetch to `SHEETS_API` + `?id=<spreadsheet>&tab=<tabName>` → returns `{ sections: [...] }` in sheet order
3. `mergeSheetData()` in `FlowsPage.jsx` merges items into base sections and auto-creates unknown ones
4. Sync button re-fetches the active tab; each tab caches after first load
5. Optional per-tab customization in `TAB_OVERRIDES` (`FlowsPage.jsx`, keyed by trimmed sheet tab name): `label`, `base` (default `[]`), `allSnake` (default `true`). The legacy `Flujo de proceso` tab uses `base: SECTIONS` + `allSnake: false`.

**Section types:**
- `layout: 'snake'` (or legacy `id: 'torre1'`) → snake/serpiente layout (horizontal grid, 4 columns). Multiple snake sections per tab are allowed.
- All other sections → vertical column layout.
- Sections are placed sequentially left-to-right in array order, each advancing the X cursor by its REAL rendered width (min `ROW_W` for snake / `V_COL_W` for vertical) plus a gap (`computeLayout()`). Do NOT hardcode X positions.
- Tabs default to `allSnake: true` (ALL auto-created sheet sections render as snake); override per tab in `TAB_OVERRIDES` (`FlowsPage.jsx`).

**Static sections (hardcoded in `roadmapData.js`, NOT from sheet):**
- `Entradas`, `Configuracion`

**Dynamic sections (items come from Google Sheets) — AUTO-GENERATED:**
- Any `## Name` marker in a sheet creates its section automatically: id = slug of the name (`slugify` in the backend parser), label = the name, color cycles `AUTO_COLORS`, sheet order = diagram order, first section becomes the snake anchor if none exists.
- NO code changes needed to add a section to a sheet. `SECTION_MAP` in the backend parser only pins legacy ids for the proceso sheet (`Torre` → `torre1`, etc.).
- To customize an auto section (subtitle, color, layout): give the tab a `base` array in `TAB_OVERRIDES` (`FlowsPage.jsx`) with an entry matching the section id — base metadata wins, items still come from the sheet. Base sections render first (leftmost), then sheet-only sections in sheet order.
- Only the legacy `Flujo de proceso` tab has a base (`SECTIONS` in `roadmapData.js`: static `Entradas`/`Configuracion` + the 6 legacy sheet sections). All other tabs are fully auto (`base: []`).

**Item types inside a section's `items` array:**
- `{ type: 'activity', id, concurrencia, actividad, sistema, modulo, info, metodo, identificacion, seguimiento, highlight }`
- `{ type: 'branch', id, label, centerNext, centerCount, paths: [{ label, concurrencia, activities: [...] }] }`
- A path's `activities` array may contain a nested `{ type: 'branch', paths: [...] }` (sub-branch, ONE nesting level). It renders as fork dot → sub-paths → join dot inside the path (`renderPath` in `computeLayout.js`). Sub-branch cards use a contrasting color from the section's (`SUB_BRANCH_COLOR` map in `computeLayout.js`).

## Google Sheets integration

- The parser and the Google credentials live in the **workapp backend** (NestJS): `workapp/server/src/flujo-diagrama/flujo-diagrama.service.ts`. This repo is PUBLIC (GitHub Pages) — never commit credentials here.
- Endpoint: `GET /api/flujo-sheets?id=<spreadsheetId>&tab=<tabName>` on the Azure backend; the URL lives in `src/lib/api.js` (`SHEETS_API`). Azure is the default; `VITE_SHEETS_API_URL` overrides it for local dev (`.env.development.local`, gitignored). The production build reads no `.env`, so Pages always hits Azure.
- The backend only validates that `id` is in its `ALLOWED_SPREADSHEET_IDS` whitelist — tabs are free. `GET {endpoint}/tabs` lists tabs starting with `Flujo` across whitelisted spreadsheets.
- All flujo endpoints require an `x-api-key` header (guard in the backend; key from `FLUJO_API_KEY` env or its private fallback). The front asks the user for the key on first load, stores it in `localStorage` (`flujo-api-key`), and re-prompts on 401. NEVER hardcode the key in this repo — it's public.
- **Adding a new flow = create a sheet tab whose name starts with `Flujo` in one of the whitelisted spreadsheets. That's it — no code, no deploys.** A backend deploy is only needed for a brand-new spreadsheet FILE (one-line whitelist addition) or parser changes.
- Legacy mode `?sheet=<key>` still works against the backend `SHEETS` map (kept for backwards compat).
- `TAB_OVERRIDES` in `FlowsPage.jsx` customizes label/base/allSnake per sheet tab name. Tab `key` = slug of the sheet tab name (used for caching and saved node positions).
- API response format: `{ sections: [{ id, label, items }] }` (sheet order preserved). `mergeSheetData` in `FlowsPage.jsx` also accepts the legacy `{ id: items }` map for backwards compat.

**Sheet structure — column headers (detected by name in the backend parser, order-independent).** Two different vocabularies are in use; a missing column just yields `''`, which is why one parser serves both:

| Field | AS IS header | TO BE header |
|---|---|---|
| `concurrencia` | Concurrencia (`Siempre`/`Eventual`) | *(empty so far)* |
| `actividad` | Actividad | Nombre Actividad |
| `sistema` | Sistema | Sistema **Interno** (prose, up to ~1300 chars) |
| `metodo` | Metodo | Metodo *(empty so far)* |
| `responsable` | Responsable | Responsable *(empty so far)* |
| `modulo`, `identificacion`, `seguimiento`, `info`, `resaltado` | Modulo, Identificación, Seguimiento, Información Actual, Resaltado | *(gone)* |
| `descripcion` | — | Descipcion Actividad (**the sheet has the typo**, the parser matches both spellings) |
| `sistemaCliente` | — | Sistema Cliente |
| `ai` | — | AI |
| `dueno`, `tiempoPromedio`, `tiempoEjecucion` | — | Dueño de la actividad, Tiempo Promedio, tiempo en que se realiza *(empty so far)* |

Traps when adding a column to `findCol` in the backend parser:

- **Keywords must be ASCII lowercase.** `findCol` normalizes the *header* (NFD + strips diacritics), not the keyword, so `'dueño'` never matches — use `'dueno'`.
- **Headers carry double spaces** (`Sistema  Interno`, `Tiempo  Promedio`), so a keyword with a single space between words won't match. Use one distinctive word.
- **`findCol` returns the first HEADER that matches any keyword**, not the first keyword. When two headers are similar (`Sistema Interno` / `Sistema Cliente`) use `findColRanked`, which tries the keywords in order.
- **Short names need `findColExact`** — `includes('ai')` would match any header containing those two letters.

**Long text vs. chips.** AS IS columns are short taxonomies, so they render as chips on the card and as counters/filters in the Resumen. TO BE columns hold paragraphs: anything longer than 40 chars is kept off the card and out of the Sistema counter (`sistemaChip` in `ActivityNode.jsx`, the length guard in `StatsPanel`), and shows up in the Detalle panel instead: two or more long texts render as sub-tabs (Descripción / Sistema interno / Sist. cliente / ✦ Capacidad AI / Información actual, `bloques` in `CardDetail`), a single one as a plain block — which is what the AS IS always hits. Counters whose column is entirely empty render `–` rather than `0` (`val()` in `DetailPanel.jsx`) so an unfilled column doesn't read as a measured zero.

**Sheet markers (go in column A):**
- `## SectionName` — section separator (auto-creates the section; `SECTION_MAP` in the backend parser only overrides legacy ids). Data rows BEFORE the first `##` marker go to an auto-created fallback section named after the sheet tab.
- `[RAMA: label]` — opens a branch
- `[RUTA: label]` — starts a path within the branch
- `[SUBRUTA: label]` — starts a sub-path inside the current path (ONE nesting level). Consecutive `[SUBRUTA:]`s in the same path fan out from the same fork; `[/SUBRUTA]` closes the sub-path. An activity row at path level after `[/SUBRUTA]` goes below the sub-join; a later `[SUBRUTA:]` then starts a NEW fork.
- `[/RAMA]` — closes the branch
- `[RUTA:]`/`[SUBRUTA:]` rows MAY carry the first activity of the path in the same row (columns B+); the parser blanks `concurrencia` for those. `## SectionName`/`[RAMA:]` rows must be alone.
- `Resaltado` column: any non-empty value → `highlight: true` (orange card)

## Critical gotchas

**Duplicate IDs crash the diagram silently.** Every activity `id` must be unique across ALL sections and ALL branch paths. Check before adding.

**CELL_H must stay in sync.** `const CELL_H` in `computeLayout.js` and `height` in `ActivityNode.jsx` must always be the same value (currently `100`). If you change one, change both.

**`centerCount` on branches.** After a branch, the next N activities are centered vertically under the join node. Set `centerCount: N` on the branch object. If you add or remove post-branch activities, update this number.

**Section order = array order.** Sections render left-to-right in array order; X positions are calculated automatically by the cursor in `computeLayout()`. Spacing between snake sections is `SNAKE_GAP_TO_SNAKE` (160px).

**Edge IDs reset once per `computeLayout` call.** `_eid` resets in `computeLayout()`, NOT inside `snakeLayout()`. Never move the reset back into `snakeLayout` — it causes duplicate edge keys across sections.

**Branch path distribution.** Paths are distributed by their REAL width (`pathWidth`): if they fit in the grid they stretch to fill it, otherwise they pack with a minimum gap, centered, and may stick out of the grid — `computeLayout()` sizes each section by its actual bounds so neighbors never overlap.

**Mini-snakes in paths are DISABLED.** Paths (rutas/sub-rutas) always render as vertical columns. The 2-column serpentine mechanism still exists behind `PATH_SNAKE_MIN` in `computeLayout.js` (set to `Infinity`; set a number like 4 to re-enable).

## UI features

- **Side panel tabs** (`DetailPanel.jsx`): `Resumen` (stats of the active flow) / `Detalle` (selected card). Selecting a card auto-switches to Detalle; state lives in `FlowsPage` (`panelView`). Inside Detalle, two or more long texts become sub-tabs.
- **Collapsible side panel**: `panelAbierto` in `FlowsPage`. Collapsed it keeps a 34px rail with the toggle — never zero width, or there would be no way to reopen it. Clicking a card reopens it.
- **Sistema filter**: clicking a system in the Resumen DIMS non-matching activity cards (opacity, `dimmed` flag in `FlowDiagram.jsx`) — it does not remove nodes, so the layout stays intact. State: `sistemaFilter` in App, cleared on tab switch.
- **Draggable nodes**: positions persist in `localStorage` per tab (`flow-positions:<tabKey>`, saved on drag stop). The "⟲ Restaurar posiciones" button (top-right Panel) clears them. Layout recomputes preserve manual positions by node id.
- **Visuals**: per-section background band (`SectionBgNode`, sized from real bounds in `computeLayout()`, pad `BG_PAD_SNAKE`/`BG_PAD_VCOL`), step number per main-sequence card (`data.step`), MiniMap bottom-left, canvas color `--canvas` in `index.css`.
- **Access key gate**: see Google Sheets integration above.

## Edge system

- `straightEdge(src, tgt, sourceHandle, targetHandle)` — straight line, for aligned handles
- `stepEdge(src, tgt, extra?)` — bezier curve, for non-aligned positions (branches, joins)

## Data conventions

- `identificacion`: comma-separated string, e.g. `'Esperas, Reprocesos'`
- `highlight: true` = orange card background ("Actividades no correspondientes")
- ID naming for sheet-generated activities: `{prefix}_{nn}` (e.g. `t1_01`, `ad_01`)
- ID naming for branch activities: `{prefix}_br{branchN}_p{pathN}_{nn}`; sub-branch activities: `{prefix}_br{branchN}_p{pathN}_sb{subPathN}_{nn}`
- Empty `identificacion` = `''` (not `null`)
