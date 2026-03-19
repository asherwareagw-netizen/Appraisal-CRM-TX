import express from 'express';
import { pool } from '../db.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

// Get all damage components library
router.get('/components', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM damage_components 
       WHERE is_active = TRUE 
       ORDER BY category, sort_order, name`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching damage components:', error);
    res.status(500).json({ error: 'Failed to fetch damage components' });
  }
});

// Get damages for a specific inspection
router.get('/inspection/:inspectionId', async (req, res) => {
  try {
    const { inspectionId } = req.params;
    
    // Verify access to inspection
    const accessCheck = await pool.query(`
      SELECT i.id FROM inspections i
      JOIN appraisals a ON i.appraisal_id = a.id
      WHERE i.id = $1 AND a.organization_id = $2
    `, [inspectionId, req.user.organization_id]);
    
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const result = await pool.query(
      `SELECT id.*, dc.category, dc.name as component_name, dc.quantity_unit, dc.quantity_label
       FROM inspection_damages id
       LEFT JOIN damage_components dc ON id.component_id = dc.id
       WHERE id.inspection_id = $1
       ORDER BY id.created_at DESC`,
      [inspectionId]
    );
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching inspection damages:', error);
    res.status(500).json({ error: 'Failed to fetch inspection damages' });
  }
});

// Add a damaged item to an inspection
router.post('/inspection/:inspectionId', async (req, res) => {
  try {
    const { inspectionId } = req.params;
    const { componentId, quantity, attributes, notes, severity } = req.body;
    
    // Verify access
    const accessCheck = await pool.query(`
      SELECT i.id, i.is_locked FROM inspections i
      JOIN appraisals a ON i.appraisal_id = a.id
      WHERE i.id = $1 AND a.organization_id = $2
    `, [inspectionId, req.user.organization_id]);
    
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    if (accessCheck.rows[0].is_locked) {
      return res.status(400).json({ error: 'Inspection is locked' });
    }
    
    // Get component details
    const component = await pool.query(
      'SELECT * FROM damage_components WHERE id = $1',
      [componentId]
    );
    
    if (component.rows.length === 0) {
      return res.status(404).json({ error: 'Component not found' });
    }
    
    const comp = component.rows[0];
    
    // Insert damage
    const result = await pool.query(
      `INSERT INTO inspection_damages 
       (inspection_id, component_id, category, component_name, quantity, quantity_unit, attributes, notes, severity)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        inspectionId,
        componentId,
        comp.category,
        comp.name,
        quantity,
        comp.quantity_unit,
        JSON.stringify(attributes || {}),
        notes || '',
        severity || 'moderate'
      ]
    );
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error adding damage:', error);
    res.status(500).json({ error: 'Failed to add damage' });
  }
});

// Update a damaged item
router.put('/:damageId', async (req, res) => {
  try {
    const { damageId } = req.params;
    const { quantity, attributes, notes, severity } = req.body;
    
    // Verify access
    const accessCheck = await pool.query(`
      SELECT id.id FROM inspection_damages id
      JOIN inspections i ON id.inspection_id = i.id
      JOIN appraisals a ON i.appraisal_id = a.id
      WHERE id.id = $1 AND a.organization_id = $2 AND i.is_locked = FALSE
    `, [damageId, req.user.organization_id]);
    
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied or inspection is locked' });
    }
    
    const result = await pool.query(
      `UPDATE inspection_damages 
       SET quantity = $1, attributes = $2, notes = $3, severity = $4, updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [quantity, JSON.stringify(attributes || {}), notes || '', severity || 'moderate', damageId]
    );
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating damage:', error);
    res.status(500).json({ error: 'Failed to update damage' });
  }
});

// Delete a damaged item
router.delete('/:damageId', async (req, res) => {
  try {
    const { damageId } = req.params;
    
    // Verify access
    const accessCheck = await pool.query(`
      SELECT id.id FROM inspection_damages id
      JOIN inspections i ON id.inspection_id = i.id
      JOIN appraisals a ON i.appraisal_id = a.id
      WHERE id.id = $1 AND a.organization_id = $2 AND i.is_locked = FALSE
    `, [damageId, req.user.organization_id]);
    
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied or inspection is locked' });
    }
    
    await pool.query('DELETE FROM inspection_damages WHERE id = $1', [damageId]);
    
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting damage:', error);
    res.status(500).json({ error: 'Failed to delete damage' });
  }
});

export default router;
