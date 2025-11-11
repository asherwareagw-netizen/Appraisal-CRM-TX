# Appraisal CRM - Texas Appraisal Process Automation

A comprehensive CRM system that automates the Texas appraisal process, allowing appraisers to focus on field inspections and negotiations while the system handles documentation, communication, and workflow tracking.

## Features Implemented

### Core Workflow Automation
✅ **Client Management** - Store and manage insured party information with insurance details
✅ **Appraisal Tracking** - Complete lifecycle tracking from demand letter to final estimate
✅ **Demand Letter Generation** - Automated PDF generation with proper Texas appraisal language
✅ **Email Tracking** - Log all communications related to each appraisal
✅ **Carrier Appraiser Detection** - Parse incoming emails to automatically detect carrier appraiser selection
✅ **Inspection Scheduling** - Schedule and track property inspections
✅ **Dynamic Inspection Forms** - Field inspection form with 8 damage categories and severity levels
✅ **Automatic Estimate Generation** - Calculate repair estimates based on inspection damage assessment
✅ **Dashboard & Analytics** - Real-time overview of all appraisals and their statuses

### Technical Implementation
- **Frontend**: React with React Router for SPA navigation
- **Backend**: Express.js REST API with secure parameterized queries
- **Database**: PostgreSQL with 8 tables for complete data management
- **PDF Generation**: PDFKit for demand letter creation
- **Security**: SQL injection protection via field whitelisting
- **Error Handling**: Error boundaries for graceful failure recovery

## Workflow Steps

1. **Create Client** - Add insured party with insurance company and claim details
2. **Create Appraisal** - Link to client, add property details and loss information
3. **Generate Demand Letter** - Create formal PDF appraisal demand letter
4. **Send to Insured** - Email demand letter to insured for signature
5. **Submit to Carrier** - Forward signed demand to insurance carrier
6. **Parse Carrier Response** - System detects carrier appraiser selection from email
7. **Schedule Inspection** - Set up field inspection date/time
8. **Complete Inspection Form** - Document damage with severity levels during field visit
9. **Generate Estimate** - System automatically calculates repair costs based on inspection
10. **Finalize Appraisal** - Complete the appraisal process

## Database Schema

### Tables
- `clients` - Insured party information
- `appraisals` - Main appraisal records with full workflow tracking
- `documents` - PDF demand letters and signature tracking
- `emails` - Email communication log and carrier response parsing
- `inspections` - Scheduled and completed property inspections
- `inspection_forms` - Reusable inspection form templates
- `estimates` - Line-item repair estimates with automatic calculation
- `notifications` - System notifications for workflow events

## API Endpoints

### Clients
- `GET /api/clients` - List all clients
- `GET /api/clients/:id` - Get client details
- `POST /api/clients` - Create new client
- `PUT /api/clients/:id` - Update client
- `DELETE /api/clients/:id` - Delete client

### Appraisals
- `GET /api/appraisals` - List all appraisals
- `GET /api/appraisals/:id` - Get appraisal details
- `POST /api/appraisals` - Create new appraisal
- `PUT /api/appraisals/:id` - Update appraisal
- `POST /api/appraisals/:id/update-status` - Update workflow status
- `DELETE /api/appraisals/:id` - Delete appraisal

### Documents
- `GET /api/documents/appraisal/:id` - List documents for appraisal
- `POST /api/documents/generate-demand-letter` - Generate PDF demand letter
- `POST /api/documents/:id/mark-signed` - Mark document as signed

### Emails
- `GET /api/emails/appraisal/:id` - List emails for appraisal
- `POST /api/emails/send` - Queue email for sending
- `POST /api/emails/parse-carrier-response` - Parse carrier email for appraiser info

### Inspections
- `GET /api/inspections/appraisal/:id` - List inspections for appraisal
- `GET /api/inspections/:id` - Get inspection details
- `POST /api/inspections` - Schedule new inspection
- `PUT /api/inspections/:id` - Update inspection with form data

### Estimates
- `GET /api/estimates/appraisal/:id` - List estimates for appraisal
- `POST /api/estimates/generate-from-inspection` - Auto-generate estimate from inspection
- `PUT /api/estimates/:id` - Update estimate line items

## Next Steps for Production

### 1. Email Integration (Required for Workflow)
Currently, email sending only logs to the database. To actually send emails:

**Option A - Use Replit Mail (Recommended)**
- Requires converting to TypeScript
- Built-in integration with automatic key management

**Option B - Configure SMTP**
Add to server environment variables:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM_EMAIL=noreply@yourcompany.com
```

Then update `server/routes/emails.js` to use nodemailer transport.

### 2. Document Storage
Currently, PDF demand letters are generated but not persisted. Implement:
- File system storage for PDFs
- Or use cloud storage (AWS S3, Google Cloud Storage)
- Update `documents` table with actual file paths

### 3. Email Receiving
For automatic carrier response detection:
- Set up email forwarding to a webhook endpoint
- Parse incoming emails automatically
- Or use email service with webhook support (SendGrid, Mailgun)

### 4. Authentication
Add user authentication for multi-user support:
- User accounts for different appraisers
- Role-based access control
- Session management

### 5. Notifications UI
Notifications are created in the database but need frontend display:
- Add notifications endpoint to API
- Create notification bell/dropdown in UI
- Real-time updates via polling or WebSockets

### 6. Advanced Features
- Calendar integration for inspection scheduling
- SMS notifications via Twilio
- Document e-signature integration (DocuSign, HelloSign)
- Umpire selection workflow
- Award tracking

## Running the Application

The application is already configured and running:
- **Frontend**: http://localhost:5000 (Vite dev server)
- **Backend**: http://localhost:3000 (Express API)
- **Database**: PostgreSQL (auto-initialized on startup)

## Environment Variables

The following are already configured:
- `DATABASE_URL` - PostgreSQL connection string
- `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` - Individual DB config

## Security Features

✅ SQL injection protection via parameterized queries and field whitelisting
✅ CORS enabled for frontend-backend communication
✅ Error boundaries for graceful error handling
✅ Input validation on API endpoints

## Technology Stack

- **Frontend**: React 19, React Router 7, Vite 7
- **Backend**: Node.js, Express 5
- **Database**: PostgreSQL (Neon)
- **PDF Generation**: PDFKit
- **Date Handling**: date-fns
- **Email (placeholder)**: Nodemailer

## Support

For questions or issues, review the code structure:
- Frontend pages: `src/pages/`
- API routes: `server/routes/`
- Database schema: `server/db.js`
