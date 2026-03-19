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

// ─── Placeholder values used in the "sample" section of Xactimate estimates ───
const SAMPLE_CLAIM_NUMBER  = '00-0000-000';
const SAMPLE_POLICY_NUMBER = '00-00-0000-0';

function toTitleCase(str) {
  return str.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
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

/**
 * Remove the sample/example block from the document.
 * We find the placeholder claim number and remove the surrounding block.
 * The block ends at the next blank line after the placeholder, or at most 800 chars later.
 * This preserves real claim data that appears further in the document.
 */
function removeSampleSection(text) {
  const idx = text.indexOf(SAMPLE_CLAIM_NUMBER);
  if (idx === -1) return text;

  // Start: back up to the last blank line before the placeholder (or max 600 chars)
  const searchStart = Math.max(0, idx - 600);
  const blockBefore = text.substring(searchStart, idx);
  const blankBefore = blockBefore.lastIndexOf('\n\n');
  const start = blankBefore !== -1 ? searchStart + blankBefore : searchStart;

  // End: forward to the next blank line after the placeholder (or max 1000 chars)
  const searchEnd = Math.min(text.length, idx + 1000);
  const blockAfter = text.substring(idx, searchEnd);
  const blankAfter = blockAfter.indexOf('\n\n');
  const end = blankAfter !== -1 ? idx + blankAfter : searchEnd;

  return text.substring(0, start) + '\n\n' + text.substring(end);
}

/**
 * Try to parse the Xactimate header line format:
 *   "LASTNAME, FIRSTNAME  CLAIM-NUMBER"
 * This appears on one of the first ~15 non-empty lines, before any labelled fields.
 * Returns { firstName, lastName, claimNumber } or null.
 */
function parseXactimateHeader(text) {
  const lines = text.split('\n').slice(0, 20);
  for (const line of lines) {
    const trimmed = line.trim();
    // Pattern: ALL-CAPS "SMITH, JOHN 43-94W7-91F" or "SMITH-JONES, MARY ANN 43-94W7-91F"
    const m = trimmed.match(/^([A-Z][A-Z\s\-']{1,30}),\s+([A-Z][A-Z\s\-']{1,30}?)\s{2,}([A-Z0-9][A-Z0-9\-]{4,25})\s*$/);
    if (m && m[3] !== SAMPLE_CLAIM_NUMBER) {
      return {
        lastName:    toTitleCase(m[1].trim()),
        firstName:   toTitleCase(m[2].trim().split(/\s+/)[0]),
        claimNumber: m[3].trim()
      };
    }
    // Some Xactimate docs only use a single space before the claim number
    const m2 = trimmed.match(/^([A-Z][A-Z\s\-']{1,30}),\s+([A-Z][A-Z\s\-']{1,25})\s+([A-Z0-9]{2,}[\-][A-Z0-9\-]{4,25})\s*$/);
    if (m2 && m2[3] !== SAMPLE_CLAIM_NUMBER) {
      return {
        lastName:    toTitleCase(m2[1].trim()),
        firstName:   toTitleCase(m2[2].trim().split(/\s+/)[0]),
        claimNumber: m2[3].trim()
      };
    }
  }
  return null;
}

/**
 * After the Xactimate header line, the next short, title-cased non-blank line
 * is typically the insurance company name.
 */
function parseXactimateCarrier(text) {
  const lines = text.split('\n').slice(0, 25);
  let foundHeader = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (!foundHeader) {
      // Detect the header line (LASTNAME, FIRSTNAME CLAIMNUM)
      if (/^[A-Z][A-Z\s\-']+,\s+[A-Z][A-Z\s\-']+\s+[A-Z0-9][A-Z0-9\-]{4,}/.test(trimmed)) {
        foundHeader = true;
      }
      continue;
    }

    // Skip lines that are clearly not a carrier name
    if (/^\d+$/.test(trimmed)) continue;             // page number
    if (/^P\.?O\.?\s*Box/i.test(trimmed)) continue;  // PO Box
    if (/\d{5}/.test(trimmed)) continue;              // zip code line
    if (/^(A |An |The )/i.test(trimmed)) continue;    // "A Participating..."
    if (/Fax|Phone|Tel:/i.test(trimmed)) continue;    // contact lines
    if (trimmed.length > 60 || trimmed.length < 3) continue;

    return trimmed;
  }
  return null;
}

/**
 * General labeled-field extractor — finds the first matching label in flat text.
 */
function extractField(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return (match[1] || match[0]).trim();
  }
  return null;
}

/**
 * Extract all matching values for a pattern (to skip placeholder matches).
 */
function extractAllMatches(text, pattern) {
  const results = [];
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  let m;
  while ((m = re.exec(text)) !== null) {
    results.push((m[1] || m[0]).trim());
  }
  return results;
}

/**
 * Extract name from labelled fields (fallback when Xactimate header not found).
 */
function extractNameFromLabels(text) {
  const lines = text.split('\n');
  const nameLabels = [
    /named\s+insured\s*[:\-]?\s*(.+)/i,
    /insured(?:'s)?\s*(?:name)?\s*[:\-]\s*(.+)/i,
    /policy\s*holder\s*[:\-]?\s*(.+)/i,
    /claimant\s*[:\-]?\s*(.+)/i,
  ];
  for (const line of lines) {
    for (const pat of nameLabels) {
      const m = line.match(pat);
      if (m) {
        const raw = m[1].trim();
        const nameParts = raw.split(/\s+/).filter(w => /^[A-Z][a-zA-Z'\-]{0,20}$/.test(w));
        if (nameParts.length >= 2 && nameParts.length <= 4) return nameParts.join(' ');
        if (nameParts.length === 1 && raw.length < 30) return raw;
      }
    }
  }
  return null;
}

/**
 * Extract full address from labeled lines, supporting multi-line Xactimate format:
 *   Property:    123 Main St
 *                Austin TX 78701
 */
function extractAddress(text) {
  const lines = text.split('\n');
  const addrLabels = [
    /(?:loss\s+location|property(?:\s+address)?|risk\s+address|location\s+of\s+loss|insured\s+location)\s*[:\-]?\s*(\d.+)/i,
    /(?:insured\s+address|mailing\s+address|home\s+address|street\s+address)\s*[:\-]?\s*(\d.+)/i,
  ];

  for (let i = 0; i < lines.length; i++) {
    for (const pat of addrLabels) {
      const m = lines[i].match(pat);
      if (m) {
        let addr = m[1].trim();
        // If the address line doesn't have a state+zip, check the next line
        if (!/[A-Z]{2}\s+\d{5}/.test(addr) && i + 1 < lines.length) {
          const nextLine = lines[i + 1].trim();
          if (nextLine && /[A-Z]{2}\s+\d{5}/.test(nextLine)) {
            addr = addr + ', ' + nextLine;
          }
        }
        if (addr.length > 5) return addr;
      }
    }
  }

  // Fallback: standalone line matching "123 Street, City, ST 12345"
  for (const line of lines) {
    const m = line.match(/^\s*(\d+\s+[A-Za-z].+,\s*[A-Za-z\s]+,\s*[A-Z]{2}\s+\d{5})\s*$/);
    if (m) return m[1].trim();
  }

  // Fallback: "123 Street\nCity ST 12345" across consecutive lines
  for (let i = 0; i < lines.length - 1; i++) {
    const street = lines[i].trim();
    const cityLine = lines[i + 1].trim();
    if (/^\d+\s+[A-Za-z]/.test(street) && /[A-Z]{2}\s+\d{5}/.test(cityLine)) {
      return street + ', ' + cityLine;
    }
  }

  return null;
}

/**
 * Extract carrier from labeled lines, with quality filters.
 */
function extractCarrierFromLabels(text) {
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
        if (val.length > 3 && val.length < 80 && !/^\d/.test(val) && !/^(of|the|a|an)\b/i.test(val)) {
          return val;
        }
      }
    }
  }
  return null;
}

function parseCarrierDocument(rawText) {
  const t = rawText.replace(/\r\n/g, '\n');

  // 1. Try to parse Xactimate header from the ORIGINAL text (before stripping)
  const xactHeader = parseXactimateHeader(t);
  const xactCarrier = parseXactimateCarrier(t);

  // 2. Strip the sample section for all remaining field extraction
  const cleaned = removeSampleSection(t);
  const flat = cleaned.replace(/\n+/g, ' ');

  // ── Claim number ──────────────────────────────────────────────────────────
  let claimNumber = xactHeader?.claimNumber || null;
  if (!claimNumber) {
    // Try labeled patterns, skipping placeholder
    const allClaims = extractAllMatches(flat, /claim\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{4,30})/i);
    claimNumber = allClaims.find(c => c !== SAMPLE_CLAIM_NUMBER) || null;
  }
  if (!claimNumber) {
    claimNumber = extractField(flat, [
      /file\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
      /reference\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{4,24})/i,
    ]);
  }

  // ── Insured name ──────────────────────────────────────────────────────────
  let firstName = '', lastName = '';
  if (xactHeader) {
    firstName = xactHeader.firstName;
    lastName  = xactHeader.lastName;
  } else {
    const nameRaw = extractNameFromLabels(cleaned);
    if (nameRaw) {
      const parts = nameRaw.trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName  = parts.slice(1).join(' ') || '';
    }
  }

  // ── Email ─────────────────────────────────────────────────────────────────
  const emailMatch = flat.match(/\b([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})\b/);
  const email = emailMatch ? emailMatch[1] : null;

  // ── Phone ─────────────────────────────────────────────────────────────────
  const phone = extractField(flat, [
    /(?:phone|tel|telephone|cell|mobile|home|contact)\s*(?:number|#)?\s*[:\-]?\s*(\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4})/i,
    /(\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4})/,
  ]);

  // ── Date of Loss ──────────────────────────────────────────────────────────
  const dolRaw = extractField(flat, [
    /date\s+of\s+loss\s*[:\-]?\s*(\w+\.?\s+\d{1,2},?\s+\d{4})/i,
    /date\s+of\s+loss\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /d\.?o\.?l\.?\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /loss\s+date\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
    /date\s+of\s+incident\s*[:\-]?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i,
  ]);
  const lossDate = normalizeDate(dolRaw);

  // ── Address ───────────────────────────────────────────────────────────────
  const addressRaw = extractAddress(cleaned);
  let streetAddress = '', city = '', state = 'TX', zip = '';
  if (addressRaw) {
    // Normalize: handle both "CITY, ST 12345" and "CITY ST 12345" after the street
    // Try the most complete pattern first: STREET, CITY[,] ST 12345
    const parts = addressRaw.match(/^(.+?),\s*([A-Za-z][A-Za-z\s]{1,30?}?),?\s+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s*$/);
    if (parts) {
      streetAddress = parts[1].trim();
      city          = parts[2].trim();
      state         = parts[3].trim();
      zip           = parts[4].trim();
    } else {
      // Fallback: extract state+zip first, then work backwards
      const stateZip = addressRaw.match(/\b([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s*$/);
      if (stateZip) {
        state = stateZip[1];
        zip   = stateZip[2];
        // Everything before "STATE ZIP" is "STREET, CITY" or "STREET CITY"
        const beforeStateZip = addressRaw.substring(0, addressRaw.lastIndexOf(stateZip[0])).trim().replace(/,\s*$/, '');
        const commaIdx = beforeStateZip.indexOf(',');
        if (commaIdx > 0) {
          streetAddress = beforeStateZip.substring(0, commaIdx).trim();
          city          = beforeStateZip.substring(commaIdx + 1).trim();
        } else {
          // No comma — try splitting at last space-sequence boundary before city word
          // Assume last "word group" is the city (e.g. "2600 GREENWOOD CT BEDFORD" → street=2600 GREENWOOD CT, city=BEDFORD)
          const lastSpace = beforeStateZip.lastIndexOf(' ');
          if (lastSpace > 0) {
            streetAddress = beforeStateZip.substring(0, lastSpace).trim();
            city          = beforeStateZip.substring(lastSpace + 1).trim();
          } else {
            streetAddress = beforeStateZip;
          }
        }
      } else {
        streetAddress = addressRaw;
      }
    }
  }

  // ── Policy number ─────────────────────────────────────────────────────────
  const allPolicies = extractAllMatches(flat, /policy\s*(?:number|#|no\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{4,30})/i);
  const policyNumber = allPolicies.find(p => p !== SAMPLE_POLICY_NUMBER) || null;

  // ── Insurance company ─────────────────────────────────────────────────────
  const carrier = xactCarrier || extractCarrierFromLabels(cleaned);

  return {
    claim_number:      claimNumber,
    first_name:        firstName,
    last_name:         lastName,
    email,
    phone,
    loss_date:         lossDate,
    address:           streetAddress,
    city,
    state,
    zip,
    policy_number:     policyNumber,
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

    // Log raw text for diagnosis
    console.log('--- CARRIER DOC RAW TEXT (first 4000 chars) ---');
    console.log(text.substring(0, 4000));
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
