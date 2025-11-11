import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT a.*, c.first_name, c.last_name, c.email as client_email
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      ORDER BY a.created_at DESC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching appraisals:', error);
    res.status(500).json({ error: 'Failed to fetch appraisals' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT a.*, c.*,
        c.id as client_id,
        c.first_name, c.last_name, c.email as client_email, c.phone as client_phone
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE a.id = $1
    `, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching appraisal:', error);
    res.status(500).json({ error: 'Failed to fetch appraisal' });
  }
});

router.post('/', async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      client_id,
      property_address,
      property_city,
      property_state,
      property_zip,
      loss_date,
      loss_type,
      notes
    } = req.body;
    
    await client.query('BEGIN');
    
    const result = await client.query(`
      INSERT INTO appraisals (
        client_id, property_address, property_city, property_state, property_zip,
        loss_date, loss_type, notes, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft')
      RETURNING *
    `, [client_id, property_address, property_city, property_state || 'TX', property_zip, loss_date, loss_type, notes]);
    
    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating appraisal:', error);
    res.status(500).json({ error: 'Failed to create appraisal' });
  } finally {
    client.release();
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    const allowedFields = [
      'client_id', 'property_address', 'property_city', 'property_state', 'property_zip',
      'loss_date', 'loss_type', 'status', 'demand_letter_sent_date', 'demand_letter_signed_date',
      'submitted_to_carrier_date', 'carrier_appraiser_name', 'carrier_appraiser_email',
      'carrier_appraiser_phone', 'carrier_appraiser_selected_date', 'inspection_scheduled_date',
      'inspection_completed_date', 'estimate_amount', 'notes'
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
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    
    const values = [id, ...Object.values(filteredUpdates)];
    
    const result = await pool.query(`
      UPDATE appraisals
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, values);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating appraisal:', error);
    res.status(500).json({ error: 'Failed to update appraisal' });
  }
});

router.post('/:id/sign', async (req, res) => {
  try {
    const { id } = req.params;
    const { signature_name, signature_data } = req.body;
    
    await pool.query(`
      UPDATE appraisals
      SET demand_letter_signed_date = CURRENT_TIMESTAMP,
          status = 'demand_signed'
      WHERE id = $1
    `, [id]);
    
    await pool.query(`
      UPDATE documents
      SET is_signed = true, signed_date = CURRENT_TIMESTAMP
      WHERE appraisal_id = $1 AND document_type = 'demand_letter'
    `, [id]);
    
    res.json({ success: true, message: 'Document signed successfully' });
  } catch (error) {
    console.error('Error signing document:', error);
    res.status(500).json({ error: 'Failed to sign document' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM appraisals WHERE id = $1 RETURNING *', [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    res.json({ message: 'Appraisal deleted successfully' });
  } catch (error) {
    console.error('Error deleting appraisal:', error);
    res.status(500).json({ error: 'Failed to delete appraisal' });
  }
});

router.post('/:id/update-status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, additionalData } = req.body;
    
    const allowedFields = [
      'status', 'demand_letter_sent_date', 'demand_letter_signed_date',
      'submitted_to_carrier_date', 'carrier_appraiser_name', 'carrier_appraiser_email',
      'carrier_appraiser_phone', 'carrier_appraiser_selected_date', 'inspection_scheduled_date',
      'inspection_completed_date', 'estimate_amount'
    ];
    
    const updateFields = { status };
    if (additionalData) {
      for (const key of Object.keys(additionalData)) {
        if (allowedFields.includes(key)) {
          updateFields[key] = additionalData[key];
        }
      }
    }
    
    const setClause = Object.keys(updateFields)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    
    const values = [id, ...Object.values(updateFields)];
    
    const result = await pool.query(`
      UPDATE appraisals
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, values);
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

export default router;
