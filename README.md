# Northline POS

Web-based restaurant point of sale for the Canadian market. React front end (this folder) backed by the Django API in `../pos_backend`.

## Run it

Start the backend first (see `../pos_backend/README.md`), then:

```bash
npm install
npm run dev      # http://localhost:5173 — forwards /api to the backend on port 8000
npm test         # unit tests (money, tax, payroll, order rules)
npm run check    # lint + type-check + tests + production build — what CI runs
npm run preview  # serve the production build
```

Needs Node 22 (`.nvmrc`).

## Signing in

There are no PINs. Each person has their own email and password, and the sign-in page has three paths:

- **Sign in** — existing accounts.
- **New restaurant** — registers a restaurant; you become its owner and get a restaurant ID.
- **Join as staff** — a team member enters the restaurant ID. They wait on a holding page until the owner approves them and picks their role (Staff screen), then their screens open by themselves.

The navigation shows only the screens the person's role includes, and only those screens have a route. Kitchen staff see the kitchen display and their attendance; floor staff see the till, floor plan, orders and reservations; the owner sees everything. The owner changes what each role sees under Staff → Roles & access.

The platform owner (created on the backend with `manage.py create_platform_owner`) signs in on the same page and gets a console of every restaurant and user instead of a till.

## What's inside

| Area | Screens |
| --- | --- |
| Service | Dashboard, Point of Sale, Floor Plan, Orders, Kitchen Display, Reservations & waitlist |
| Management | Menu, Inventory, Guests & loyalty |
| Team | Staff, Attendance (time clock + timesheets), Payroll |
| Insights | Reports (sales, menu engineering, labour, taxes, end of day), Settings |

## Screen sizes

Built for phones (360 px and up), tablets in either orientation, and desktop.

- Under 768 px: bottom tab bar, the cheque opens from a "View order" bar, dialogs become bottom sheets, tables drop secondary columns.
- 768–1023 px: menu and cheque side by side, navigation behind the menu button.
- 1024 px and up: sidebar (collapsible to an icon rail).

## Data

Everything is stored by the backend. A change appears on the screen that made it immediately and is sent to the server in the background; other devices pick it up within about two seconds (open `/kitchen` on a second device to use it as a kitchen display). If the server refuses a change, the reason is shown and the screen reloads the real state.

Only three things stay in the browser: the sign-in token, the cheque being entered (per tab, so two tills never share a half-entered order) and the theme and language.

## Rules the code enforces

- A cheque is `open` until its balance is zero. Each part of a split payment is saved as it is taken.
- Cash is rounded to the nearest 5¢ on every cash payment; the rounding is stored on the payment, so the cash drawer reconciles to the cent.
- The tax province and the tip are fixed at the first payment — changing Settings later never alters a paid receipt.
- Only `open → void` and `paid → refunded` are possible. Void, refund, discounts above 25% and timesheet edits need a role with that permission. The front end hides what a role may not do; the backend enforces it.
- A table holds at most one open cheque and is released only by paying, voiding or moving that cheque.
- Attendance is marked by a manager (or any role given that permission), never by the team member. A clock-out after midnight closes the previous day's shift; a shift never clocked out is flagged and paid 0 hours until a manager corrects it.
- Approving a payroll run stores its figures and locks that period's timesheets.

## Where things live

- `src/config.ts` — product constants and the list of permissions a role can hold
- `src/nav.ts` — every screen (routes are built from it; a role lists the screens it opens)
- `src/store.ts` — app state (Zustand): shows a change at once, sends it to the server, applies what comes back
- `src/lib/api.ts` — the HTTP client and sign-in token
- `src/lib/tax.ts` — GST / HST / PST / QST by province, food vs. liquor, balances
- `src/lib/payroll.ts` — pay periods, hours, overtime, vacation pay, CPP / EI / income-tax estimates
- `src/lib/platform.ts` — storage that cannot throw, lazy screens that survive a deploy, online status, offline registration
- `src/data/` — menu categories and modifier groups (the menu itself lives in the backend)
- `src/components/` — shared UI (`ui.tsx`), charts, payment flow, error boundary
- `src/pages/` — one file per screen
- `src/**/*.test.ts` — tests sit next to the code they cover

## Deploying

The build is static files in `dist/`. Any host works as long as unknown paths fall back to `index.html` (the app uses real URLs such as `/kitchen`).

- **Netlify / Cloudflare Pages**: `public/_redirects` is included.
- **nginx or Docker**: `nginx.conf` (which forwards `/api/` to the backend) and `Dockerfile` are included (`docker build -t northline-pos . && docker run -p 8080:80 northline-pos`). The Docker image has not been built on this machine — treat it as untested.
- **Sub-folder** (e.g. `example.com/pos/`): build with `BASE_PATH=/pos/`. In PowerShell: `$env:BASE_PATH='/pos/'; npm run build`. In Git Bash prefix the command with `MSYS_NO_PATHCONV=1`, otherwise the shell rewrites the path.
- Serve over HTTPS. Offline mode and "install as app" need it (localhost is exempt).

## Offline

The production build registers a small service worker (`sw.js`, generated in `vite.config.ts`) so the app shell loads instantly and survives a brief drop. Data always comes from the server: without a connection the top bar shows an Offline badge and changes are refused with a message rather than queued.

## Browsers

Built for current Chrome, Edge, Safari and Firefox. Only Edge (Chromium) has been tested so far, at 360, 390, 820, 1180 and 1440 px wide — check Safari on an iPad before a pitch.

Tax rates and payroll deductions are starting values. Confirm them with an accountant and replace the payroll estimates with CRA tables before paying staff from them.
