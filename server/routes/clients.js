import express from 'express';
import { pool } from '../db.js';
import { requireAuth, requireOrganization, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.get('/', async (req, res) => {
  try {
    let result;
    
    if (req.user.role === 'owner' || req.user.role === 'admin') {
      result = await pool.query('SELECT * FROM clients WHERE organization_id = $1 ORDER BY created_at DESC', [req.user.organization_id]);
    } else {
      // Limited users only see clients associated with their shared appraisals
      result = await pool.query(`
        SELECT DISTINCT c.*
        FROM clients c
        INNER JOIN appraisals a ON c.id = a.client_id
        INNER JOIN appraisal_access aa ON a.id = aa.appraisal_id
        WHERE aa.user_id = $1 AND c.organization_id = $2
        ORDER BY c.created_at DESC
      `, [req.user.id, req.user.organization_id]);
    }
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching clients:', error);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let result;
    
    if (req.user.role === 'owner' || req.user.role === 'admin') {
      result = await pool.query('SELECT * FROM clients WHERE id = $1 AND organization_id = $2', [id, req.user.organization_id]);
    } else {
      // Limited users can only see clients from their shared appraisals
      result = await pool.query(`
        SELECT DISTINCT c.*
        FROM clients c
        INNER JOIN appraisals a ON c.id = a.client_id
        INNER JOIN appraisal_access aa ON a.id = aa.appraisal_id
        WHERE c.id = $1 AND aa.user_id = $2 AND c.organization_id = $3
      `, [id, req.user.id, req.user.organization_id]);
    }
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching client:', error);
    res.status(500).json({ error: 'Failed to fetch client' });
  }
});

router.post('/', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const {
      first_name,
      last_name,
      email,
      phone,
      address,
      city,
      state,
      zip_code,
      insurance_company,
      policy_number,
      claim_number
    } = req.body;
    
    const result = await pool.query(`
      INSERT INTO clients (
        first_name, last_name, email, phone, address, city, state, zip_code,
        insurance_company, policy_number, claim_number, organization_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [first_name, last_name, email, phone, address, city, state || 'TX', zip_code, insurance_company, policy_number, claim_number, req.user.organization_id]);
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating client:', error);
    res.status(500).json({ error: 'Failed to create client' });
  }
});

router.put('/:id', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    const allowedFields = [
      'first_name', 'last_name', 'email', 'phone', 'address', 'city', 'state', 'zip_code',
      'insurance_company', 'policy_number', 'claim_number'
    ];
    
    const filteredUpdates = {};
    for (const key of Object.keys(updates)) {
      if (allowedFields.includes(key)) {
        filteredUpdates[key] = updates[key];
      }
    }
    
    if (Object.keys(filteredUpdates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }
    
    const setClause = Object.keys(filteredUpdates)
      .map((key, index) => `${key} = $${index + 3}`)
      .join(', ');
    
    const values = [id, req.user.organization_id, ...Object.values(filteredUpdates)];
    
    const result = await pool.query(`
      UPDATE clients
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND organization_id = $2
      RETURNING *
    `, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating client:', error);
    res.status(500).json({ error: 'Failed to update client' });
  }
});

router.delete('/:id', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM clients WHERE id = $1 AND organization_id = $2 RETURNING *', [id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    
    res.json({ message: 'Client deleted successfully' });
  } catch (error) {
    console.error('Error deleting client:', error);
    res.status(500).json({ error: 'Failed to delete client' });
  }
});

export default router;
