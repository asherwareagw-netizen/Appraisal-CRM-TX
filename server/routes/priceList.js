import express from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/price-list', requireAuth, async (req, res) => {
  try {
    const { category, group, search } = req.query;
    let query = 'SELECT * FROM xactimate_price_list WHERE 1=1';
    const params = [];
    let paramCount = 1;

    if (category) {
      query += ` AND cat = $${paramCount}`;
      params.push(category);
      paramCount++;
    }

    if (group) {
      query += ` AND group_code = $${paramCount}`;
      params.push(group);
      paramCount++;
    }

    if (search) {
      query += ` AND (description ILIKE $${paramCount} OR cat ILIKE $${paramCount} OR sel ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }

    query += ' ORDER BY cat, sel';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching price list:', error);
    res.status(500).json({ error: 'Failed to fetch price list items' });
  }
});

router.get('/price-list/categories', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT DISTINCT cat, group_code, group_description 
      FROM xactimate_price_list 
      ORDER BY cat
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

router.get('/price-list/:id', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM xactimate_price_list WHERE id = $1',
      [req.params.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Price list item not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching price list item:', error);
    res.status(500).json({ error: 'Failed to fetch price list item' });
  }
});

router.post('/scope-items', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    const { inspection_id, items } = req.body;

    if (!inspection_id || !items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'inspection_id and items array required' });
    }

    const inspection = await client.query(
      'SELECT * FROM inspections WHERE id = $1 AND organization_id = $2',
      [inspection_id, req.user.organization_id]
    );

    if (inspection.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }

    await client.query('BEGIN');

    // Delete existing scope items for this inspection to prevent duplicates
    await client.query(
      'DELETE FROM scope_items WHERE inspection_id = $1',
      [inspection_id]
    );

    // Insert new scope items
    const insertedItems = [];
    for (const item of items) {
      const result = await client.query(
        `INSERT INTO scope_items 
         (inspection_id, price_list_item_id, quantity, notes, created_by) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING *`,
        [inspection_id, item.price_list_item_id, item.quantity, item.notes || '', req.user.id]
      );
      insertedItems.push(result.rows[0]);
    }

    await client.query('COMMIT');
    res.status(201).json(insertedItems);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating scope items:', error);
    res.status(500).json({ error: 'Failed to create scope items' });
  } finally {
    client.release();
  }
});

router.get('/scope-items/inspection/:inspectionId', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
         si.*,
         pl.cat,
         pl.sel,
         pl.description,
         pl.unit,
         pl.unit_cost,
         pl.activity,
         pl.group_code,
         pl.group_description
       FROM scope_items si
       LEFT JOIN xactimate_price_list pl ON si.price_list_item_id = pl.id
       WHERE si.inspection_id = $1
       ORDER BY si.created_at`,
      [req.params.inspectionId]
    );

    const inspection = await pool.query(
      'SELECT * FROM inspections WHERE id = $1 AND organization_id = $2',
      [req.params.inspectionId, req.user.organization_id]
    );

    if (inspection.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching scope items:', error);
    res.status(500).json({ error: 'Failed to fetch scope items' });
  }
});

router.put('/scope-items/:id', requireAuth, async (req, res) => {
  try {
    const { quantity, notes } = req.body;

    const existing = await pool.query(
      `SELECT si.*, i.organization_id 
       FROM scope_items si
       JOIN inspections i ON si.inspection_id = i.id
       WHERE si.id = $1`,
      [req.params.id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Scope item not found' });
    }

    if (existing.rows[0].organization_id !== req.user.organization_id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await pool.query(
      `UPDATE scope_items 
       SET quantity = $1, notes = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [quantity, notes, req.params.id]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating scope item:', error);
    res.status(500).json({ error: 'Failed to update scope item' });
  }
});

router.delete('/scope-items/:id', requireAuth, async (req, res) => {
  try {
    const existing = await pool.query(
      `SELECT si.*, i.organization_id 
       FROM scope_items si
       JOIN inspections i ON si.inspection_id = i.id
       WHERE si.id = $1`,
      [req.params.id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Scope item not found' });
    }

    if (existing.rows[0].organization_id !== req.user.organization_id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await pool.query('DELETE FROM scope_items WHERE id = $1', [req.params.id]);
    res.json({ message: 'Scope item deleted successfully' });
  } catch (error) {
    console.error('Error deleting scope item:', error);
    res.status(500).json({ error: 'Failed to delete scope item' });
  }
});

export default router;
