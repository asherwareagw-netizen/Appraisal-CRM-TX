import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

router.get('/appraisal/:appraisalId', async (req, res) => {
  try {
    const { appraisalId } = req.params;
    const result = await pool.query(
      'SELECT * FROM inspections WHERE appraisal_id = $1 ORDER BY created_at DESC',
      [appraisalId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching inspections:', error);
    res.status(500).json({ error: 'Failed to fetch inspections' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM inspections WHERE id = $1', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching inspection:', error);
    res.status(500).json({ error: 'Failed to fetch inspection' });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      appraisal_id,
      scheduled_date,
      inspector_name,
      notes
    } = req.body;
    
    const result = await pool.query(`
      INSERT INTO inspections (appraisal_id, scheduled_date, inspector_name, notes, status)
      VALUES ($1, $2, $3, $4, 'scheduled')
      RETURNING *
    `, [appraisal_id, scheduled_date, inspector_name, notes]);
    
    await pool.query(`
      UPDATE appraisals 
      SET inspection_scheduled_date = $1, status = 'inspection_scheduled'
      WHERE id = $2
    `, [scheduled_date, appraisal_id]);
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating inspection:', error);
    res.status(500).json({ error: 'Failed to create inspection' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { inspection_data, status, completed_date } = req.body;
    
    const result = await pool.query(`
      UPDATE inspections
      SET inspection_data = $1, status = $2, completed_date = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `, [JSON.stringify(inspection_data), status, completed_date, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    if (status === 'completed') {
      await pool.query(`
        UPDATE appraisals 
        SET inspection_completed_date = $1, status = 'inspection_completed'
        WHERE id = $2
      `, [completed_date, result.rows[0].appraisal_id]);
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating inspection:', error);
    res.status(500).json({ error: 'Failed to update inspection' });
  }
});

router.get('/forms/list', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM inspection_forms WHERE is_active = true ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching forms:', error);
    res.status(500).json({ error: 'Failed to fetch forms' });
  }
});

router.post('/forms', async (req, res) => {
  try {
    const { name, description, form_fields } = req.body;
    
    const result = await pool.query(`
      INSERT INTO inspection_forms (name, description, form_fields)
      VALUES ($1, $2, $3)
      RETURNING *
    `, [name, description, JSON.stringify(form_fields)]);
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating form:', error);
    res.status(500).json({ error: 'Failed to create form' });
  }
});

export default router;
