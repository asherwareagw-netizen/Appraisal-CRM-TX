import express from 'express';
import { pool } from '../db.js';
import { generateScopeFromDamages, upsertScopeItems } from '../services/newAutoScopeGenerator.js';
import { generateEstimateFromInspection } from '../services/estimateGenerator.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.get('/appraisal/:appraisalId', async (req, res) => {
  try {
    const { appraisalId } = req.params;
    const result = await pool.query(
      'SELECT * FROM estimates WHERE appraisal_id = $1 ORDER BY created_at DESC',
      [appraisalId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching estimates:', error);
    res.status(500).json({ error: 'Failed to fetch estimates' });
  }
});

// Generate or re-generate estimate from inspection damages → scope items → estimate
router.post('/generate-from-inspection', async (req, res) => {
  const client = await pool.connect();
  try {
    const { inspection_id } = req.body;

    if (!inspection_id) {
      return res.status(400).json({ error: 'inspection_id is required' });
    }

    // Verify access (org-scoped)
    const inspResult = await client.query(
      `SELECT i.*, a.organization_id FROM inspections i
       JOIN appraisals a ON i.appraisal_id = a.id
       WHERE i.id = $1 AND a.organization_id = $2`,
      [inspection_id, req.user.organization_id]
    );

    if (inspResult.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }

    await client.query('BEGIN');

    // Generate scope items from recorded damages
    const scopeItems = await generateScopeFromDamages(inspection_id, client);

    if (scopeItems.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'No damages recorded for this inspection. Add damage items first.' });
    }

    // Save scope items (replaces previous auto-generated ones)
    await upsertScopeItems(inspection_id, scopeItems, client);

    // Delete any existing estimate so we can regenerate it
    await client.query('DELETE FROM estimates WHERE inspection_id = $1', [inspection_id]);

    // Generate estimate from scope items
    const estimate = await generateEstimateFromInspection(inspection_id, req.user.id, client);

    if (!estimate) {
      await client.query('ROLLBACK');
      return res.status(500).json({ error: 'Failed to generate estimate from scope items' });
    }

    // Update appraisal total
    await client.query(
      `UPDATE appraisals SET estimate_amount = $1, status = 'estimate_generated' WHERE id = $2`,
      [estimate.total, inspResult.rows[0].appraisal_id]
    );

    await client.query('COMMIT');
    res.status(201).json({ estimate, scope_items_count: scopeItems.length });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error generating estimate:', error);
    res.status(500).json({ error: 'Failed to generate estimate' });
  } finally {
    client.release();
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { line_items, status } = req.body;
    
    let subtotal = 0;
    line_items.forEach(item => {
      subtotal += item.total;
    });
    
    const tax = subtotal * 0.0825;
    const total = subtotal + tax;
    
    const result = await pool.query(`
      UPDATE estimates
      SET line_items = $1, subtotal = $2, tax = $3, total = $4, status = $5, updated_at = CURRENT_TIMESTAMP
      WHERE id = $6
      RETURNING *
    `, [JSON.stringify(line_items), subtotal, tax, total, status, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Estimate not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating estimate:', error);
    res.status(500).json({ error: 'Failed to update estimate' });
  }
});

export default router;
