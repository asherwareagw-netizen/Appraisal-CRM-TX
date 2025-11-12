import express from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { pool } from '../db.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});
const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM carriers 
      WHERE is_active = true AND organization_id = $1
      ORDER BY company_name
    `, [req.user.organization_id]);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching carriers:', error);
    res.status(500).json({ error: 'Failed to fetch carriers' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM carriers WHERE id = $1 AND organization_id = $2', [id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Carrier not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching carrier:', error);
    res.status(500).json({ error: 'Failed to fetch carrier' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { company_name, email_address, phone, notes } = req.body;
    
    if (!company_name || !email_address) {
      return res.status(400).json({ error: 'Company name and email address are required' });
    }
    
    const result = await pool.query(`
      INSERT INTO carriers (company_name, email_address, phone, notes, organization_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [company_name, email_address, phone, notes, req.user.organization_id]);
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ error: 'A carrier with this company name already exists' });
    }
    console.error('Error creating carrier:', error);
    res.status(500).json({ error: 'Failed to create carrier' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { company_name, email_address, phone, notes } = req.body;
    
    const result = await pool.query(`
      UPDATE carriers
      SET company_name = COALESCE($1, company_name),
          email_address = COALESCE($2, email_address),
          phone = COALESCE($3, phone),
          notes = COALESCE($4, notes),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $5 AND organization_id = $6
      RETURNING *
    `, [company_name, email_address, phone, notes, id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Carrier not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating carrier:', error);
    res.status(500).json({ error: 'Failed to update carrier' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(`
      UPDATE carriers
      SET is_active = false,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND organization_id = $2
      RETURNING *
    `, [id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Carrier not found' });
    }
    
    res.json({ message: 'Carrier deactivated successfully' });
  } catch (error) {
    console.error('Error deleting carrier:', error);
    res.status(500).json({ error: 'Failed to delete carrier' });
  }
});

router.post('/import', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    let csvContent = req.file.buffer.toString('utf-8');
    csvContent = csvContent.replace(/^\uFEFF/, '');
    
    let records;
    try {
      records = parse(csvContent, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true
      });
    } catch (parseError) {
      return res.status(400).json({ error: 'Invalid CSV format: ' + parseError.message });
    }

    if (records.length === 0) {
      return res.status(400).json({ error: 'CSV file contains no data rows' });
    }

    const headers = Object.keys(records[0]).map(h => h.toLowerCase());
    
    const companyKey = Object.keys(records[0]).find(k => 
      k.toLowerCase().includes('ic name') || k.toLowerCase().includes('company') || k.toLowerCase().includes('name')
    );
    const emailKey = Object.keys(records[0]).find(k => 
      k.toLowerCase().includes('email')
    );
    const phoneKey = Object.keys(records[0]).find(k => 
      k.toLowerCase().includes('phone')
    );
    const notesKey = Object.keys(records[0]).find(k => 
      k.toLowerCase().includes('comment') || k.toLowerCase().includes('note')
    );

    if (!companyKey) {
      return res.status(400).json({ 
        error: 'CSV must contain a company name column',
        found_headers: headers
      });
    }

    let imported = 0;
    const errors = [];

    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      
      const company_name = record[companyKey]?.trim();
      const email_address = record[emailKey]?.trim() || null;
      const phone = phoneKey ? record[phoneKey]?.trim() : null;
      const notes = notesKey ? record[notesKey]?.trim() : null;

      if (!company_name) {
        errors.push(`Row ${i + 2}: Missing company name`);
        continue;
      }

      if (email_address) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email_address)) {
          errors.push(`Row ${i + 2}: Invalid email address "${email_address}"`);
          continue;
        }
      }

      try {
        await pool.query(`
          INSERT INTO carriers (company_name, email_address, phone, notes)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (company_name) DO UPDATE
          SET email_address = EXCLUDED.email_address,
              phone = EXCLUDED.phone,
              notes = EXCLUDED.notes,
              is_active = true,
              updated_at = CURRENT_TIMESTAMP
        `, [company_name, email_address, phone, notes]);
        imported++;
      } catch (error) {
        errors.push(`Row ${i + 2}: ${error.message}`);
      }
    }

    res.json({ 
      imported, 
      total: records.length,
      errors: errors.length > 0 ? errors : undefined,
      message: `Successfully imported ${imported} of ${records.length} carriers${errors.length > 0 ? ` (${errors.length} errors)` : ''}`
    });
  } catch (error) {
    console.error('Error importing carriers:', error);
    if (error.message === 'Only CSV files are allowed') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to import carriers: ' + error.message });
  }
});

export default router;
