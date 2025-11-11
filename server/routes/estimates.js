import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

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

router.post('/generate-from-inspection', async (req, res) => {
  try {
    const { inspection_id } = req.body;
    
    const inspectionResult = await pool.query(
      'SELECT * FROM inspections WHERE id = $1',
      [inspection_id]
    );
    
    if (inspectionResult.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    const inspection = inspectionResult.rows[0];
    const inspectionData = inspection.inspection_data || {};
    
    const lineItems = [];
    let subtotal = 0;
    
    const priceMap = {
      roof_damage: { name: 'Roof Repair/Replacement', basePrice: 8500 },
      structural_damage: { name: 'Structural Repairs', basePrice: 12000 },
      water_damage: { name: 'Water Damage Restoration', basePrice: 5500 },
      interior_damage: { name: 'Interior Repairs', basePrice: 4500 },
      exterior_damage: { name: 'Exterior Repairs', basePrice: 6000 },
      hvac_damage: { name: 'HVAC Repairs', basePrice: 3500 },
      electrical_damage: { name: 'Electrical Repairs', basePrice: 2500 },
      plumbing_damage: { name: 'Plumbing Repairs', basePrice: 2000 }
    };
    
    Object.keys(inspectionData).forEach(key => {
      if (priceMap[key] && inspectionData[key]) {
        const severity = inspectionData[`${key}_severity`] || 'moderate';
        const multiplier = severity === 'severe' ? 1.5 : severity === 'minor' ? 0.6 : 1;
        const price = priceMap[key].basePrice * multiplier;
        
        lineItems.push({
          description: priceMap[key].name,
          quantity: 1,
          unit_price: price,
          total: price,
          severity: severity
        });
        
        subtotal += price;
      }
    });
    
    const tax = subtotal * 0.0825;
    const total = subtotal + tax;
    
    const result = await pool.query(`
      INSERT INTO estimates (appraisal_id, inspection_id, line_items, subtotal, tax, total, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'draft')
      RETURNING *
    `, [inspection.appraisal_id, inspection_id, JSON.stringify(lineItems), subtotal, tax, total]);
    
    await pool.query(`
      UPDATE appraisals
      SET estimate_amount = $1, status = 'estimate_generated'
      WHERE id = $2
    `, [total, inspection.appraisal_id]);
    
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error generating estimate:', error);
    res.status(500).json({ error: 'Failed to generate estimate' });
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
