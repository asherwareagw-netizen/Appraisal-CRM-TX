import express from 'express';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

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

function extractName(text) {
  // Look line-by-line for name labels to avoid grabbing subsequent label words
  const lines = text.split('\n');
  const nameLabels = [
    /named\s+insured\s*[:\-]?\s*(.+)/i,
    /insured(?:'s)?\s*(?:name)?\s*[:\-]\s*(.+)/i,
    /policy\s*holder\s*[:\-]?\s*(.+)/i,
    /claimant\s*[:\-]?\s*(.+)/i,
    /customer(?:\s+name)?\s*[:\-]?\s*(.+)/i,
  ];
  for (const line of lines) {
    for (const pat of nameLabels) {
      const m = line.match(pat);
      if (m) {
        const raw = m[1].trim();
        // Only words that look like name parts (capitalized, letters/hyphens/apostrophes)
        const nameParts = raw.split(/\s+/).filter(w => /^[A-Z][a-zA-Z'\-]{0,20}$/.test(w));
        if (nameParts.length >= 2 && nameParts.length <= 4) {
          return nameParts.join(' ');
        }
        if (nameParts.length === 1 && raw.length < 30) return raw;
      }
    }
  }
  return null;
}

function extractAddress(text) {
  // Search line-by-line for address labels to capture the full address on that line
  const lines = text.split('\n');
  const addrLabels = [
    /(?:loss\s+location|property\s+address|risk\s+address|location\s+of\s+loss)\s*[:\-]?\s*(\d.+)/i,
    /(?:insured\s+address|mailing\s+address|home\s+address|street\s+address)\s*[:\-]?\s*(\d.+)/i,
  ];
  for (const line of lines) {
    for (const pat of addrLabels) {
      const m = line.match(pat);
      if (m && m[1].trim().length > 5) return m[1].trim();
    }
  }
  // Fallback: look for a standalone address line (number + street + state + zip pattern)
  for (const line of lines) {
    const m = line.match(/^\s*(\d+\s+[A-Za-z].+,\s*[A-Za-z\s]+,\s*[A-Z]{2}\s+\d{5})\s*$/);
    if (m) return m[1].trim();
  }
  return null;
}

function extractCarrier(text) {
  const lines = text.split('\n');
  const patterns = [
    /(?:insurance\s+company|carrier|insurer|underwriter)\s*[:\-]?\s*(.+)/i,
    /(?:written\s+by|issued\s+by)\s*[:\-]?\s*(.+)/i,
  ];
  for (const line of lines) {
    for (const pat of patterns) {
      const m = line.match(pat);
      if (m) {
        const val = m[1].trim();
        if (val.length > 3 && val.length < 80 && !/^\d/.test(val)) return val;
      }
    }
  }
  return null;
}

function parseCarrierDocument(text) {
  const t = text.replace(/\r\n/g, '\n');
  const flat = t.replace(/\n+/g, ' ');

  // Claim number — search flat text
  const claimNumber = extractField(flat, [
    /claim\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{4,30})/i,
    /claim\s*id\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
    /file\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
    /reference\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
  ]);

  // Insured name — line-by-line to avoid over-capture
  const insuredRaw = extractName(t);
  let firstName = '', lastName = '';
  if (insuredRaw) {
    const parts = insuredRaw.trim().split(/\s+/);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ') || '';
  }

  // Email
  const emailMatch = flat.match(/\b([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})\b/);
  const email = emailMatch ? emailMatch[1] : null;

  // Phone — prefer labeled, fall back to first bare number
  const phone = extractField(flat, [
    /(?:phone|tel|telephone|cell|mobile|home|contact)\s*(?:number|#)?\s*[:\-]?\s*(\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4})/i,
    /(\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4})/,
  ]);

  // Date of Loss
  const dolRaw = extractField(flat, [
    /date\s+of\s+loss\s*[:\-]?\s*(\w+\.?\s+\d{1,2},?\s+\d{4})/i,
    /date\s+of\s+loss\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /d\.?o\.?l\.?\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /loss\s+date\s*[:\-]?\s*(\w+\.?\s+\d{1,2},?\s+\d{4})/i,
    /loss\s+date\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /date\s+of\s+incident\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
  ]);
  const lossDate = normalizeDate(dolRaw);

  // Address — line-by-line for full address capture
  const addressRaw = extractAddress(t);
  let streetAddress = '', city = '', state = 'TX', zip = '';
  if (addressRaw) {
    // Try "123 Main St, City, ST 12345"
    const parts = addressRaw.match(/^(.*?),\s*([A-Za-z][A-Za-z\s]{1,30}?),?\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)/);
    if (parts) {
      streetAddress = parts[1].trim();
      city = parts[2].trim();
      state = parts[3].trim();
      zip = parts[4].trim();
    } else {
      // Try to at least split street from city/state/zip
      const stateZip = addressRaw.match(/([A-Z]{2})\s+(\d{5})/);
      const commaIdx = addressRaw.lastIndexOf(',');
      if (stateZip && commaIdx > 0) {
        streetAddress = addressRaw.substring(0, commaIdx).trim();
        state = stateZip[1];
        zip = stateZip[2];
        const cityMatch = addressRaw.substring(commaIdx + 1).match(/([A-Za-z\s]+)[,\s]+[A-Z]{2}/);
        if (cityMatch) city = cityMatch[1].trim();
      } else {
        streetAddress = addressRaw;
        const zipMatch = addressRaw.match(/(\d{5})(?:-\d{4})?/);
        if (zipMatch) zip = zipMatch[1];
        const stateMatch = addressRaw.match(/\b([A-Z]{2})\s+\d{5}/);
        if (stateMatch) state = stateMatch[1];
      }
    }
  }

  // Policy number
  const policyNumber = extractField(flat, [
    /policy\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{4,30})/i,
  ]);

  // Carrier — line-by-line
  const carrier = extractCarrier(t);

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
      const parser = new PDFParse({ data: req.file.buffer });
      const result = await parser.getText();
      text = result.text;
      await parser.destroy();
    } else {
      text = req.file.buffer.toString('utf-8');
    }

    if (!text || text.trim().length < 20) {
      return res.status(422).json({
        error: 'Could not read text from this document. The PDF may be scanned/image-based. Please try a text-based PDF.'
      });
    }

    // Log raw text to help diagnose extraction issues
    console.log('--- CARRIER DOC RAW TEXT (first 2000 chars) ---');
    console.log(text.substring(0, 2000));
    console.log('--- END RAW TEXT ---');

    const extracted = parseCarrierDocument(text);
    console.log('--- EXTRACTED FIELDS ---', JSON.stringify(extracted, null, 2));
    res.json({ success: true, extracted });
  } catch (error) {
    console.error('Document parsing error:', error);
    res.status(500).json({ error: 'Failed to parse document. Please ensure it is a valid PDF.' });
  }
});

export default router;
