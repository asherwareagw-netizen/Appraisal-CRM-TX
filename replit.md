# Appraisal CRM - Replit Configuration

## Overview

This is a full-stack Texas Appraisal Process Automation CRM. It automates the entire appraisal workflow from client intake through final estimate generation. The system handles demand letter creation, email communication, field inspection scheduling, damage assessment, and automatic Xactimate-style estimate generation based on a price list.

**Core workflow:**
1. Create clients and appraisals
2. Generate and send demand letters (PDF via PDFKit)
3. Parse carrier responses from email
4. Schedule and conduct field inspections
5. Record damage using a price-list-aware inspection form
6. Auto-generate estimates from inspection data mapped to Xactimate price list items

The system is designed for appraisal firms handling insurance claims in Texas, with multi-user/organization support and role-based access control.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework:** React 19 with React Router v7 for client-side SPA navigation
- **Build Tool:** Vite (port 5000, proxies `/api` calls to backend on port 3000)
- **Entry Point:** `src/main.jsx` loaded via `index.html`
- **Styling:** Custom CSS variables in `src/index.css` and `src/App.css` (no CSS framework)
- The frontend is a single-page app. All API calls go to `/api/*` which Vite proxies to the Express backend in development.

### Backend
- **Framework:** Express.js v5 running on port 3000
- **Module System:** ES Modules (`"type": "module"`)
- **Entry Point:** `server/index.js`
- **Structure:** Route files in `server/routes/`, service logic in `server/services/`, config in `server/config/`
- Routes are organized by domain: appraisals, clients, inspections, estimates, emails, documents, carriers, team, notes, notifications, price list, inspection scopes, inspection damages, files, calendar, Gmail, Google OAuth, settings, auth

### Database
- **Database:** PostgreSQL (connected via `pg` Pool using `DATABASE_URL` environment variable)
- **Schema initialization:** Done in `server/db.js` via `initializeDatabase()` which runs `CREATE TABLE IF NOT EXISTS` statements on startup
- **No ORM/migration tool** (raw SQL with parameterized queries for security)

**Key tables:**
- `clients` - Insured party contact and insurance info
- `appraisals` - Core appraisal records with full workflow status tracking
- `documents` - PDF demand letters
- `emails` - Email communication log
- `inspections` - Scheduled and completed inspections
- `inspection_damages` - Individual damage records per inspection linked to `damage_components`
- `damage_components` - Library of damage types with quantity units
- `scope_items` - Generated scope line items per inspection
- `estimates` - Auto-generated estimates from scope items
- `xactimate_price_list` - Imported Xactimate-style price list (Cat/Sel/Desc/Unit/Unit Cost)
- `component_scope_rules` - Maps damage components to price list items for auto-scoping
- `carriers` - Insurance carrier directory
- `users`, `organizations`, `organization_users`, `sessions` - Auth and multi-tenant support
- `appraisal_access` - Per-appraisal access control for non-admin users
- `notifications` - In-app notifications (mentions, workflow events)
- `roof_scopes` - Detailed roof inspection data
- `inspection_availability` - Inspector calendar availability blocks
- `google_oauth_connections`, `google_oauth_states` - Google OAuth tokens per user

### Authentication & Authorization
- **Session-based auth** using cookies (`session_token`, 30-day expiry)
- Passwords hashed with `bcrypt` (10 rounds)
- Sessions stored in `sessions` table
- Middleware in `server/middleware/auth.js` attaches `req.user` and `req.organization` to every request
- **Role system:** `owner` > `admin` > `user` within each organization
- `requireAuth`, `requireOrganization`, `requireRole` middleware guard routes
- `loadAppraisalForUser` middleware enforces per-appraisal access via `appraisal_access` table
- Multi-tenant: all data is scoped to `organization_id`

### Key Feature: Auto-Estimate Generation
This is the core automation feature:
1. Inspector completes field inspection and records damages in `inspection_damages`
2. Damages reference `damage_components` (a seeded library)
3. `component_scope_rules` maps each damage component → Xactimate price list item
4. `newAutoScopeGenerator.js` reads damages, applies rules, creates `scope_items`
5. `estimateGenerator.js` reads scope items, looks up unit costs from `xactimate_price_list`, and generates an `estimates` record with line items
6. The price list was imported from a CSV via `server/importPriceList.js`

**Roof estimate mapping** is also handled by `server/config/roofEstimateMapping.js` which maps shingle types/configurations to specific Xactimate Cat+Sel codes.

### Carrier Document Parser
- `server/routes/documentParser.js` — POST `/api/parse-carrier-doc`
- Accepts PDF or text file uploads (up to 25MB via multer memory storage)
- Uses `pdf-parse` (CommonJS-compatible via `createRequire`) to extract raw text from PDFs
- Regex-based extraction of: claim number, insured name, email, phone, address (with city/state/zip split), date of loss, policy number, insurance company
- Frontend component: `src/components/CarrierDocUploader.jsx` — drag-and-drop upload, shows extracted fields in an editable form, "Apply to File" callback
- Integrated into **New Appraisal modal** (`Appraisals.jsx`): optional doc upload at top auto-fills client + appraisal form; supports "New Client" (inline creation) or "Existing Client" toggle
- Integrated into **Appraisal Detail** (`AppraisalDetail.jsx`): "Upload Carrier Doc" button in Client Information card opens modal; parsed data applied to both client and appraisal records via PUT calls

### PDF Generation
- `pdfkit` generates demand letters server-side in `server/routes/documents.js`
- `docxtemplater` + `pizzip` used for inspection document generation in `server/services/inspectionDocGenerator.js`

### Email
- **Outbound email:** Resend API (`resend` package) via `server/services/emailService.js`
- **Gmail integration:** Google OAuth per-user Gmail send/read via `server/services/gmailService.js`
- **Inbox scanning:** `server/routes/gmail.js` scans Gmail to match incoming emails to appraisals by claim number

### Google Integrations
- **Google Calendar:** Creates inspection events via `server/services/googleCalendarService.js`
- **Google OAuth:** Per-user OAuth flow in `server/services/googleOAuthService.js` and `server/routes/googleOAuth.js`
- OAuth tokens stored in `google_oauth_connections` table per user

### File Uploads
- `multer` handles file uploads; files stored on disk in `/uploads/` directory
- Carriers can be bulk-imported via CSV upload (`server/routes/carriers.js`)

### Carrier Management
- Default carrier list seeded from a CSV asset file (`SFY_Insurance_Contacts_FULL_*.csv`) via `server/services/carrierSeedService.js`
- Seeding is tracked per organization with a version number to avoid duplicates

## External Dependencies

| Service | Purpose | Integration |
|---|---|---|
| **PostgreSQL** | Primary database | `pg` Pool via `DATABASE_URL` env var |
| **Resend** | Transactional email sending | `resend` npm package, `RESEND_API_KEY` env var |
| **Google Gmail API** | Read/send emails per user | OAuth 2.0, `googleapis` package |
| **Google Calendar API** | Create inspection calendar events | OAuth 2.0, `googleapis` package |
| **PDFKit** | PDF demand letter generation | Server-side, no external service |
| **Docxtemplater + PizZip** | Word document generation for inspection reports | Server-side, no external service |
| **Xactimate Price List** | Master pricing data for estimates | CSV imported into `xactimate_price_list` table |
| **Carrier CSV** | Default insurance carrier directory | CSV seeded into `carriers` table per org |

**Required environment variables:**
- `DATABASE_URL` - PostgreSQL connection string
- `RESEND_API_KEY` - Resend email API key
- `GOOGLE_CLIENT_ID` - Google OAuth client ID
- `GOOGLE_CLIENT_SECRET` - Google OAuth client secret
- `REPLIT_DEV_DOMAIN` - Auto-set by Replit; used for CORS and OAuth redirect URIs
- `PORT` - Backend port (defaults to 3000)
- `NODE_ENV` - Controls SSL mode for DB connection

**Replit-specific:**
- Frontend runs on port 5000 (Vite dev server) and proxies `/api` to port 3000
- CORS is configured to allow `*.replit.dev` and `*.replit.app` origins
- Google OAuth clients (`gmailClient.js`, `calendarClient.js`) also support Replit Connectors via `REPLIT_CONNECTORS_HOSTNAME` and `REPL_IDENTITY` env vars as an alternative auth path