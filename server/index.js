import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import { pool } from './db.js';
import { authMiddleware } from './middleware/auth.js';
import appraisalRoutes from './routes/appraisals.js';
import clientRoutes from './routes/clients.js';
import inspectionRoutes from './routes/inspections.js';
import emailRoutes from './routes/emails.js';
import documentRoutes from './routes/documents.js';
import estimateRoutes from './routes/estimates.js';
import carrierRoutes from './routes/carriers.js';
import gmailRoutes from './routes/gmail.js';
import calendarRoutes from './routes/calendar.js';
import settingsRoutes from './routes/settings.js';
import authRoutes from './routes/auth.js';
import fileRoutes from './routes/files.js';
import googleOAuthRoutes from './routes/googleOAuth.js';
import teamRoutes from './routes/team.js';
import notesRoutes from './routes/notes.js';
import notificationsRoutes from './routes/notifications.js';
import inspectionScopesRoutes from './routes/inspectionScopes.js';
import priceListRoutes from './routes/priceList.js';
import inspectionDamagesRoutes from './routes/inspectionDamages.js';
import documentParserRoutes from './routes/documentParser.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: process.env.REPLIT_DEV_DOMAIN 
    ? [`https://${process.env.REPLIT_DEV_DOMAIN}:5000`, `https://${process.env.REPLIT_DEV_DOMAIN}`]
    : ['http://localhost:5000', 'http://localhost:3000'],
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());
app.use(authMiddleware);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Appraisal CRM Server Running' });
});

app.use('/api/appraisals', appraisalRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/inspections', inspectionRoutes);
app.use('/api/emails', emailRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/estimates', estimateRoutes);
app.use('/api/carriers', carrierRoutes);
app.use('/api/gmail', gmailRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/google', googleOAuthRoutes);
app.use('/api/team', teamRoutes);
app.use('/api', notesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/inspection-scopes', inspectionScopesRoutes);
app.use('/api', priceListRoutes);
app.use('/api/inspection-damages', inspectionDamagesRoutes);
app.use('/api', documentParserRoutes);

app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) {
    const frontendUrl = process.env.REPLIT_DEV_DOMAIN 
      ? `https://${process.env.REPLIT_DEV_DOMAIN}:5000${req.url}`
      : `http://localhost:5000${req.url}`;
    return res.redirect(frontendUrl);
  }
  next();
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
