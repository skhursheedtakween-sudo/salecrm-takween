# TDS Sales Workspace & CRM — Frontend

**Status:** all 5 phases of the build order are done, and every screen in the design is built. All data comes from the API. Until Parveen's API is ready, local development (`npm run dev`) uses MSW mock data. **Production builds contain no mock code, sample data or demo password.**

- **Phase 1:** sign-in, layout, sidebar, notifications, Team & Roles, Settings & Audit.
- **Phase 2:** Lead Requests, Excel Import, All Leads, Research Queue, Tasks, lead drawer (Research, Details, history).
- **Phase 3:** Outreach Desk, Follow-ups & Meetings, Sales Pipeline (drag and drop or dropdown), logging calls, emails and DMs in the drawer.
- **Phase 4:** Proposals, Clients & Handover, Website Enquiries (with the form simulator), the Deal & proposals tab.
- **Phase 5:** Dashboard (per role), Reports, Excel Export, Workflow & Gaps. Export buttons are on Tasks, All Leads, Research Queue, Outreach Desk, Lead Requests, Reports and Excel Import / Export.

**Stack:** React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, TanStack Query 5, React Hook Form, Zod 4, exceljs and papaparse (Excel and CSV), and MSW 2 (mock API, development only). `npm audit` reports 0 vulnerabilities.

**Design source:** the team prototype (claude.ai/artifact/5yX5cWWSQwQjEFyRbSXuZ2). It has the same layout, colours, screen names, table columns, field labels and button labels. The few differences are listed below.

## Run it

You need Node.js 18 or newer.

```bash
npm install
npm run dev          # http://localhost:5173 — uses the MSW mock data
npm run typecheck    # TypeScript check only
npm run build        # TypeScript check + production build into dist/
npm run preview      # serve the dist/ build at http://localhost:4173 (needs the real API)
npm run build:demo   # hosted DEMO with sample data → dist-demo/ (for checking only)
```

**Demo build (`npm run build:demo`):** it builds the app with the mock API and sample data into `dist-demo/`, so it can be checked on a real host before the API is ready. It reads `.env.demo`.
- It includes the demo password and the role chips, so share its link only with the people checking it.
- It needs HTTPS, because the mock runs in a service worker. Hostinger subdomains have free SSL.
- Data resets on every reload.

**Deploying to Hostinger (demo or production):**
1. Run `npm run build:demo` (or `npm run build` for production).
2. Upload everything inside `dist-demo/` (or `dist/`), including the hidden `.htaccess`, to the subdomain's `public_html` folder.
3. `.htaccess` makes screen URLs like `/lead-requests` work on reload, forces HTTPS and adds the security headers.
4. Deploy on a subdomain, for example `salescrm.takweendemo2.com`. The app expects to be at the root of the site.

**Mock sign-in (local development only):** every mock user's password is `demo1234`, and the sign-in page has one quick-preview chip per role. None of this is in a production build.

**Switching to Parveen's API:** copy `.env.example` to `.env`, then set:

```
VITE_API_BASE_URL=https://<api-host>/api
VITE_USE_MOCKS=false
```

If `VITE_API_BASE_URL` is empty, requests go to `/api` on the same host. A production build (`npm run build`) always uses the real API, whatever `VITE_USE_MOCKS` says.

**QA helpers (local mock mode only):**
- **Error states:** add `?mockFail=<word>` to the URL. Every endpoint whose path contains `<word>` will fail, so you can see the error states. For example, `/team?mockFail=users`.
- **Loading states:** add `?mockSlow=1`. Every request will take 2 seconds, so you can see the loading states.
- **Mock data resets** when the page reloads, but you stay signed in. To keep data while switching roles, use **Sign out** and don't reload.

## Deploy to Hostinger

1. **Build on your computer, not the server.** Copy `.env.example` to `.env` and set `VITE_API_BASE_URL` to the live API. Then run `npm install` and `npm run build`. The API address is built into the page and its security policy, so rebuild whenever it changes.
2. **Upload what's inside `dist/`:** `index.html`, the `assets/` folder and `.htaccess`. These are 6 files. Put them in the domain's or subdomain's folder in hPanel → File Manager, for example `public_html/` or the subdomain's own folder. Never upload `node_modules`, `src` or `.env`.
3. **Turn on SSL** for that domain in hPanel (free SSL).
4. **`.htaccess` handles the server side:** HTTPS redirect, opening any screen URL directly (no 404 on refresh), security headers and caching.
5. **Updating:** build again, then delete the old `assets/` folder on the server before uploading the new one. File names change on every build, so old files would pile up and use your inode limit.

## Rules followed

- **All data comes from the API.** Nothing is saved in the browser's storage: no data, no token. None of the prototype's localStorage data or logic is used.
- **Screens and buttons follow the permissions the API returns at sign-in,** never role names.
  - **Screens:** `page:<key>`.
  - **Actions:** `users:manage`, `roles:manage`, `work:transfer`, `settings:edit`, `audit:view`, `requests:create`, `leads:create`, `leads:assign`, `leads:delete`, `leads:all`, `tasks:manage` and `import:run`.
  - **Per-record rights:** they come on the record as `can: { … }`, for example `request.can.manage`, `proposal.can.approve` and `client.can.recordPayment`.
  - **Direct links:** opening a screen by URL without permission shows "Access denied".
- **Every screen has loading, empty and error states.** Load errors have a "Try again" button. "Access denied" doesn't, because trying again won't help.
- **Success messages only show after the API confirms a save.** If a save fails, the form keeps what was typed. Server field errors show under the matching field.
- **Dropdown options come from the API:** `GET /lookups` and `GET /lookups/sales`. Filtering, paging and tab counts are done on the server.
- **Excel import:** the file (`.xlsx` or `.csv`, up to 10 MB and 5,000 rows) is read in the browser, and the user matches the columns. The duplicate and validity check (`POST /imports/check`) and the import itself (`POST /imports`) are done by the API.
- **Excel export:** the API returns the rows (`GET /exports/{kind}`), and the browser saves them as an .xlsx file. "Download template" has the column headings only, with no data.
- **Lead drawer:** it opens on any screen with `?lead=<id>` in the URL, so links and the Back button work.
- **Every sign-in starts on the Dashboard,** as in the design.
- **Mobile and tablet:**
  - Below 900px the sidebar becomes a slide-in "Menu", as in the design.
  - Below 640px, form fields use the full width.
  - Wide tables scroll sideways inside their panel instead of squeezing the text.
  - The page itself never scrolls sideways (checked at 1366, 1024, 768 and 390px).
- **On hold: the Won, payment and discount approval rules.** The frontend never decides these. The Approve, Mark sent, Accepted, Record payment and handover buttons, and moving a deal to Won, only work when the API allows them. A refused move shows the API's reason. When management confirms the rules, only the server changes. For now the mock follows the design's behaviour, and each of these rules is marked `ON HOLD` in `src/mocks/db3.ts`.

## Security

**Built into the frontend (all tested):**
- **Session:** the session is meant to be an httpOnly cookie that JavaScript can't read. Every request is sent with `credentials: "include"`. If the API also returns a token, it is kept in memory only, never in localStorage or sessionStorage.
- **CSRF:** if the API sets a readable `XSRF-TOKEN` cookie, the frontend sends it back as an `X-XSRF-TOKEN` header on every change.
- **URL ids:** every id used in an API path is URL-encoded. A link like `?lead=../users` calls `/api/leads/..%2Fusers` (not found), never another endpoint.
- **XSS:** all text is shown as text, through React. The code never sets raw HTML or runs eval. A lead named `<img src=x onerror=alert(1)>` shows as plain text.
- **Content Security Policy:** in production builds the page can only load its own scripts and only talk to itself and the API (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`). The page also has a `strict-origin-when-cross-origin` referrer policy and a `noindex` tag, so search engines don't list it.
- **Excel import safety:**
  - Files over 10 MB or 5,000 rows are refused.
  - Only `.xlsx` and `.csv` are accepted. Old `.xls` files must be saved as `.xlsx` first.
  - Column names such as `__proto__` and `constructor` are dropped.
- **Excel export safety:** text that starts with `=`, `+`, `-` or `@` is saved with a leading apostrophe, so it can't run as a formula when the file is opened in Excel.
- **Production build is clean:**
  - No sourcemaps.
  - No mock service worker, sample data, demo password, QA helpers, form simulator or demo labels. (Checked by searching `dist/`.)
- **Dependencies:** `npm audit` reports 0 vulnerabilities. Two packages inside exceljs (`unzipper`, `uuid`) are pinned to patched versions in `package.json → overrides`.

**Must be done on the server (for Parveen):**
1. **Session cookie:** set it with `HttpOnly`, `Secure` and `SameSite=Lax` (or `Strict`). Give it a short idle timeout. Clear it on `POST /auth/logout`.
2. **CSRF:** check the `X-XSRF-TOKEN` header on every POST, PATCH, PUT and DELETE.
3. **Permissions:** enforce every permission and `can` rule on the server. The frontend only hides buttons, so it is not a security control. Check that the user may see each record (the mock's `visibleLeads` shows the rules).
4. **Validation:** validate every field on the server. Use parameterised SQL. Never trust ids, roles or amounts sent by the browser.
5. **Sign-in:** rate-limit `/auth/login` and lock accounts after repeated failures. Hash passwords with bcrypt or argon2. Give the same error for a wrong email and a wrong password.
6. **CORS:** allow only the frontend's own domain, with credentials. Never use `*`.
7. **Security headers:** send these from the web server:
   - `Content-Security-Policy` with `frame-ancestors 'none'`
   - `Strict-Transport-Security`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy`
   - `Permissions-Policy`

   Serve the site over HTTPS only.
8. **Import limits:** apply the same limits on the server (size, number of rows, required contact details).
9. **Audit log:** keep it for assignments, payments, approvals and deletions (see the Settings & Audit screen). Never store passwords or card data.

## Files (all NEW)

| File | What it does |
|---|---|
| `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js` | Project setup. The design's colours are in `tailwind.config.js`. |
| `.env.example` | API settings (see "Switching to Parveen's API"). |
| `.env.demo` | Settings for `npm run build:demo` (mock API on). |
| `public/.htaccess` | Hostinger / Apache: screen URLs open the app, HTTPS only, security headers, caching. Copied into every build. |
| `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css` | Entry point, routes, and the shared styles (buttons, chips, panels, tables). |
| `src/api/contract.ts`, `contract2.ts`, `contract3.ts` | **Provisional API contract**: every type and endpoint, by phase. When Parveen's contract arrives, update these. |
| `src/api/client.ts` | `fetch` wrapper: base URL, bearer token, `ApiError` with field errors, and handling for an expired session (401). |
| `src/api/endpoints.ts`, `endpoints2.ts`, `endpoints3.ts` | TanStack Query hooks for every endpoint. Screens only use these. |
| `src/auth/AuthContext.tsx` | Sign-in and sign-out, saved session, and the `can()` and `canPage()` permission checks. |
| `src/mocks/db.ts`, `db2.ts`, `db3.ts` | **Development only.** Mock data (the design's 24 people, 6 requests and 120 leads) and the server rules. Not in production builds. |
| `src/mocks/handlers.ts`, `handlers2.ts`, `handlers3.ts`, `browser.ts` | **Development only.** MSW mock API, including the permission and validation checks the real API should also do. |
| `src/components/ui/index.tsx` | Badge, Panel, Table, Modal, Fld, Sel, Pager, Bars, and the Loading, Empty, Error and QueryState components. |
| `src/components/ui/Toast.tsx`, `Export.tsx` | Bottom-right message, and the "Export Excel" button. |
| `src/layout/AppLayout.tsx`, `Notifications.tsx` | Sidebar, top bar, global search, page title, notification panel. |
| `src/lib/pages.ts`, `useOpenLead.ts`, `dates.ts` | Screen list (names, order, URLs), opening the lead drawer, date helpers. |
| `src/lib/excel.ts` | Reading `.xlsx` and `.csv` files (with limits) and writing `.xlsx` files (with formula-injection protection). |
| `src/lib/env.ts` | The mock switch: on in `npm run dev` and `build:demo`, never in `npm run build`. |
| `src/pages/SignIn.tsx`, `Dashboard.tsx` | Sign-in, Dashboard. |
| `src/pages/Tasks.tsx`, `Requests.tsx`, `Leads.tsx`, `LeadTable.tsx`, `Research.tsx`, `DataTools.tsx` | Tasks, Lead Requests (with Manage assignments & leads), All Leads and Add lead, the shared lead list, Research Queue, Excel Import / Export. |
| `src/pages/Outreach.tsx`, `Followups.tsx`, `Pipeline.tsx` | Outreach Desk, Follow-ups & Meetings, Sales Pipeline. |
| `src/pages/Proposals.tsx`, `Clients.tsx`, `Enquiries.tsx` | Proposals, Clients & Handover, Website Enquiries. |
| `src/pages/Reports.tsx`, `Process.tsx`, `Team.tsx`, `SettingsAudit.tsx` | Reports, Workflow & Gaps, Team & Roles, Settings & Audit. |
| `src/pages/LeadDrawer.tsx` | Lead drawer with four tabs: Activity (log and history), Research, Deal & proposals, and Details. |
| `public/.htaccess` | Hostinger / Apache settings: HTTPS, page refresh on any screen, security headers, caching. Copied into `dist/` on every build. |
| `public/mockServiceWorker.js` | **Development and demo only.** The MSW worker. It is generated, so don't edit it. The production build removes it. |

## Differences from the prototype

**Needed for production:**
1. **Sign-in:** it uses email and password instead of picking an employee. The prototype itself said "Password login is added in production". The prototype's small note "Prototype for management review · sample data" on the sign-in page is not shown.
2. **Employee email:** employees have a work email, because sign-in needs it. It is shown under the name in Team & Roles and is a field in Add / Edit employee.
3. **"Reset demo data" is removed** from Settings, because it only made sense for data kept in the browser.
4. **Lead list export:** "Export Excel" exports the selected leads, or every lead you can see, filtered by lead request. The prototype exported whatever was filtered on screen.
5. **Follow-up date:** the "Follow-up / meeting date" field is only active for outcomes that need a date (callback, meeting). This way a "Not interested" call can't create a callback.

**Demo items removed from production (as you asked):**
6. **Record payment:** the button says "Record payment" instead of "Record payment (demo)".
7. **Proposals note:** the line "Sending is simulated in this prototype." is gone from Proposals.
8. **Website form simulator:** it is only shown in local mock mode. In production, real enquiries come from the websites through `POST /enquiries`.
9. **Download template:** the file has the column headings only, without the "Example Clinic" sample row.
10. **Old `.xls` files:** they can't be uploaded. The secure Excel library reads `.xlsx` and `.csv`.

**Design text kept as-is that is now out of date.** I haven't changed these without your OK:
- **Lead Requests distribution picker:** it says "leads are split equally". The mock now gives each lead to someone who can use its contact details (review fix 1 below).
- **Workflow & Gaps, "Production needs":** it says "Prototype keeps data in one browser". The data now comes from the API.
- **Website Enquiries simulator sites:** they are the prototype's `takweendigitalservices.co.uk` and `thexenoagency.com`. The brief asks for TDS / Takween Connect labels. The list comes from `GET /lookups/sales`, so the API can change it.

## Review fixes built into the mock API (Parveen should do the same on the server)

These are server rules. The screens don't change.

1. **Distribution follows contact details.** Email leads go to Email Outreach, phone leads to Cold Calling and social leads to Social. Sales Executives can take any lead, and the least-loaded person goes first.
2. **Placeholder values don't create duplicates.** "N/A", "-", "none" and similar values count as empty, so they never match each other.
3. **A lead needs contact details.** Rows with no phone, email or social handle are marked Invalid.
4. **Hand-off tasks close themselves.** "Assign research", "Research N leads" and "Distribute researched leads" close when the next step is done.
5. **"Generate" tasks wait for the full quantity.** They close only once the requested number of leads has been uploaded.
6. **All-disqualified requests show the right status.** A request whose leads were all disqualified doesn't show "In outreach".
7. **Deals don't fall back a stage.** A deal at Interested, Meeting or later keeps its stage when a "Could not be reached", "Message sent" or follow-up call is logged.
8. **Callback tasks match the outcome.** A callback or meeting task is only created for outcomes that need a date.
9. **Enquiry tasks close on reply.** Marking an enquiry replied closes its "Reply to website enquiry" task.

## Open questions for Parveen

1. **The API contract.** All endpoints in `src/api/contract*.ts` are provisional. Each file ends with its endpoint list.
2. **Auth:** bearer token or cookie, and the exact permission names.
3. **Team & Roles counts:** whether the leads, open tasks and overdue counts come with `GET /users`.
4. **Work transfer result:** the provisional version returns `{ leadsMoved, tasksMoved, requestsMoved }`.
5. **Lead lists and per-record rights:** whether tab counts come with `GET /leads`, and whether per-record rights come as `can: { … }`.
6. **Excel import:** whether rows are checked as JSON (as built), or the file is uploaded to the server.
7. **ON HOLD rules:** the rules for Won, payments and discount approval, once management confirms them.
8. **Report-day time zone** for "overdue" and the daily reports: UK or Pakistan.
9. **Website enquiry sites and labels:** TDS / Takween Connect.
