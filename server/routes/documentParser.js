import express from 'express';
import multer from 'multer';
import { createRequire } from 'module';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf', 'text/plain'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and text files are supported'));
    }
  }
});

router.use(requireAuth);
router.use(requireOrganization);

function extractField(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return (match[1] || match[0]).trim();
  }
  return null;
}

function normalizeDate(dateStr) {
  if (!dateStr) return null;
  const cleaned = dateStr.replace(/\s+/g, ' ').trim();
  const d = new Date(cleaned);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }
  const mmddyyyy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (mmddyyyy) {
    const [, m, d2, y] = mmddyyyy;
    const year = y.length === 2 ? '20' + y : y;
    return `${year}-${m.padStart(2, '0')}-${d2.padStart(2, '0')}`;
  }
  return null;
}

function parseCarrierDocument(text) {
  const t = text.replace(/\r\n/g, '\n');
  const flat = t.replace(/\n+/g, ' ');

  const claimNumber = extractField(flat, [
    /claim\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
    /claim\s*id\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
    /file\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
    /reference\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
  ]);

  const insuredRaw = extractField(flat, [
    /named\s+insured\s*[:\-]?\s*([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,4})/i,
    /insured(?:'s)?\s*(?:name)?\s*[:\-]?\s*([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,4})/i,
    /policy\s*holder\s*[:\-]?\s*([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,4})/i,
    /claimant\s*[:\-]?\s*([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,4})/i,
    /customer\s*[:\-]?\s*([A-Z][a-zA-Z'\-]+(?:\s+[A-Z][a-zA-Z'\-]+){1,4})/i,
  ]);

  let firstName = '', lastName = '';
  if (insuredRaw) {
    const parts = insuredRaw.trim().split(/\s+/);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ') || '';
  }

  const emailMatch = flat.match(/\b([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})\b/);
  const email = emailMatch ? emailMatch[1] : null;

  const phone = extractField(flat, [
    /(?:phone|tel|cell|mobile|home|contact)\s*(?:number|#)?\s*[:\-]?\s*(\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4})/i,
    /(\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4})/,
  ]);

  const dolRaw = extractField(flat, [
    /date\s+of\s+loss\s*[:\-]?\s*(\w+ \d{1,2},?\s+\d{4})/i,
    /date\s+of\s+loss\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /d\.?o\.?l\.?\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /loss\s+date\s*[:\-]?\s*(\w+ \d{1,2},?\s+\d{4})/i,
    /loss\s+date\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /date\s+of\s+incident\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
  ]);
  const lossDate = normalizeDate(dolRaw);

  const addressRaw = extractField(flat, [
    /(?:loss\s+location|property\s+address|risk\s+address|location\s+of\s+loss)\s*[:\-]?\s*(\d+[^\n\r,;]{5,80})/i,
    /(?:insured\s+address|mailing\s+address|home\s+address)\s*[:\-]?\s*(\d+[^\n\r,;]{5,80})/i,
  ]);

  let streetAddress = '', city = '', state = 'TX', zip = '';
  if (addressRaw) {
    const parts = addressRaw.match(/^(.*?),\s*([A-Za-z\s]+),?\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)/);
    if (parts) {
      streetAddress = parts[1].trim();
      city = parts[2].trim();
      state = parts[3].trim();
      zip = parts[4].trim();
    } else {
      streetAddress = addressRaw.trim();
      const zipMatch = addressRaw.match(/(\d{5})(?:-\d{4})?/);
      if (zipMatch) zip = zipMatch[1];
      const stateMatch = addressRaw.match(/\b([A-Z]{2})\s+\d{5}/);
      if (stateMatch) state = stateMatch[1];
    }
  }

  const policyNumber = extractField(flat, [
    /policy\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
  ]);

  const carrier = extractField(flat, [
    /(?:insurance\s+company|carrier|insurer|underwriter)\s*[:\-]?\s*([A-Z][A-Za-z\s&,\.]{3,50}?)(?:\n|,|\.|$)/i,
  ]);

  return {
    claim_number: claimNumber,
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
    loss_date: lossDate,
    address: streetAddress,
    city,
    state,
    zip,
    policy_number: policyNumber,
    insurance_company: carrier,
  };
}

router.post('/parse-carrier-doc', upload.single('document'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    let text = '';

    if (req.file.mimetype === 'application/pdf') {
      const data = await pdfParse(req.file.buffer);
      text = data.text;
    } else {
      text = req.file.buffer.toString('utf-8');
    }

    if (!text || text.trim().length < 20) {
      return res.status(422).json({
        error: 'Could not read text from this document. The PDF may be scanned/image-based. Please try a text-based PDF.'
      });
    }

    const extracted = parseCarrierDocument(text);
    res.json({ success: true, extracted });
  } catch (error) {
    console.error('Document parsing error:', error);
    res.status(500).json({ error: 'Failed to parse document. Please ensure it is a valid PDF.' });
  }
});

export default router;
