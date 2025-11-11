import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM carriers 
      WHERE is_active = true 
      ORDER BY company_name
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching carriers:', error);
    res.status(500).json({ error: 'Failed to fetch carriers' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM carriers WHERE id = $1', [id]);
    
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
      INSERT INTO carriers (company_name, email_address, phone, notes)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [company_name, email_address, phone, notes]);
    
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
      WHERE id = $5
      RETURNING *
    `, [company_name, email_address, phone, notes, id]);
    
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
      WHERE id = $1
      RETURNING *
    `, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Carrier not found' });
    }
    
    res.json({ message: 'Carrier deactivated successfully' });
  } catch (error) {
    console.error('Error deleting carrier:', error);
    res.status(500).json({ error: 'Failed to delete carrier' });
  }
});

export default router;
