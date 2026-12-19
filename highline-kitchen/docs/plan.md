# Highline Kitchen Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Public Arabic site where customers configure a 3D kitchen and submit an order that staff manage in a password-protected dashboard, with email + WhatsApp.

**Architecture:** Static pages in `public/` served by Netlify; two Netlify Functions (`orders`, `login`) store orders in Netlify Blobs (one key per order); a hidden Netlify Form duplicates each order for email notifications. Pure logic (validation, tokens, order ids, layout geometry, WhatsApp text) lives in small modules tested with `node --test`.

**Tech Stack:** Node 22, Netlify Functions (default-handler API, `.mjs`), `@netlify/blobs` >= 7, Three.js (vendored from npm into `public/vendor`), vanilla HTML/CSS/JS, Playwright for the end-to-end check.

**Spec:** `highline-kitchen/docs/design.md`

## Global Constraints
- All customer/staff UI in Arabic, `dir="rtl"`, mobile-first.
- No CDN at runtime: Three.js served from `public/vendor/`.
- Admin password only from env `ADMIN_PASSWORD`; token = HMAC-SHA256, 7-day expiry.
- Order id format `HK-YYMMDD-XXXX` (XXXX = 4 chars from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`).
- Statuses (exact keys): `new`, `contacted`, `scheduled`, `measured`, `closed`, `cancelled`.
- Saudi mobile normalized to `9665XXXXXXXX`; accepted inputs `05XXXXXXXX`, `5XXXXXXXX`, `+9665…`, `009665…`, Arabic-Indic digits.

## Review Focus
- Arabic-Indic digits (٠٥٥…) in phone → must normalize, not reject. (Task 1 test)
- Oversized/garbage snapshot data URL → rejected/dropped, order still saved. (Task 1 test)
- Expired or tampered admin token → 401. (Task 1 test)
- WebGL unavailable → page still shows designs (static fallback) and the order form works. (Task 4 manual/E2E)
- Double-click submit → only one order created (button disabled during request). (Task 4 E2E)

---

### Task 1: Core logic modules + tests
**Files:** Create `netlify/lib/orders-core.mjs`, `netlify/lib/auth.mjs`, `tests/core.test.mjs`, `package.json`.
**Produces:**
- `normalizePhone(input: string): string|null`
- `validateOrder(body: object): {ok:true, order:object}|{ok:false, errors:string[]}` — required: name (2–80), phone, city; optional: district, area (number 1–200 m²), contactTime, notes (≤1000), design {style, layout, cabinet, counter}, snapshot (data:image/jpeg|png, ≤ 400 KB else dropped).
- `makeOrderId(date: Date, rand?: ()=>number): string`
- `STATUSES: string[]`; `applyUpdate(order, patch): order` (status in STATUSES, staffNotes ≤ 2000, measureDate ISO or '').
- `signToken(secret, nowMs, ttlMs=7d): string`; `verifyToken(token, secret, nowMs): boolean`; `checkPassword(input, expected): boolean` (timing-safe).
- [ ] Write tests for each (incl. Review Focus rows 1–3) → run `node --test tests/` → FAIL → implement → PASS → commit.

### Task 2: Netlify Functions
**Files:** Create `netlify/functions/orders.mjs` (path `/api/orders`, `/api/orders/:id`), `netlify/functions/login.mjs` (path `/api/login`), `netlify.toml`.
- POST `/api/orders` public → validate, id, `createdAt`, status `new`, store `orders` blob key = id (strong consistency) → `{id}` 201.
- GET `/api/orders` (auth) → list all, newest first, without snapshot; GET `/api/orders/:id` (auth) → with snapshot.
- PATCH `/api/orders/:id` (auth) → applyUpdate; DELETE (auth).
- POST `/api/login` `{password}` → `{token}` or 401.
- [ ] Handler test with an in-memory store injected via `createHandler(store)` → PASS → commit.

### Task 3: 3D kitchen engine
**Files:** `public/js/kitchen3d.js`, `public/js/designs.js`, vendored `public/vendor/three.module.min.js`, `public/vendor/addons/{OrbitControls,RoomEnvironment}.js` (+ import map).
**Produces:** `createKitchenViewer(canvas, opts) → {setDesign(design), snapshot(): string, dispose()}`; `DESIGNS` (6 styles: id, nameAr, defaults {layout, cabinet, counter}, handle, accent); `CABINET_COLORS`, `COUNTERTOPS`, `LAYOUTS` (`straight`, `l`, `u`, `island`).
- Procedural: floor, 2 walls, base runs per layout, counters, wall cabinets, backsplash, sink, hob+hood, tall fridge column, island, pendants, handles per style.
- [ ] Verify in Playwright screenshot per layout; no console errors → commit.

### Task 4: Customer pages
**Files:** `public/index.html`, `public/css/style.css`, `public/js/app.js`, `public/js/config.js`, hidden Netlify form `order-notification` in index.html.
- Sections: hero (live 3D), designs grid, configurator (3D + option chips), order form, how-it-works, footer + floating WhatsApp.
- Submit: disable button → POST `/api/orders` → POST form `order-notification` (urlencoded, includes id + summary) → success panel with id + WhatsApp link to company number with summary.
- [ ] E2E: fill + submit against local server → success panel shows `HK-` id → commit.

### Task 5: Admin dashboard
**Files:** `public/admin.html`, `public/js/admin.js` (+ styles).
- Login → token in localStorage; stats per status; filters + search; order drawer (snapshot, design, call link, WhatsApp customer with prefilled greeting, status select, measure date, staff notes, save, delete); CSV export (UTF-8 BOM).
- [ ] E2E: login, see order, change status, persists after reload → commit.

### Task 6: Deploy
- Create Netlify project, set `ADMIN_PASSWORD` (secret), enable forms, deploy, smoke test live, tell user to add email under Forms → notifications.
