import express from 'express';
import { pool } from '../db.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.post('/:inspectionId/roof', async (req, res) => {
  const client = await pool.connect();
  try {
    const { inspectionId } = req.params;
    const roofData = req.body;
    
    await client.query('BEGIN');
    
    const existingResult = await client.query(
      'SELECT id FROM roof_scopes WHERE inspection_id = $1',
      [inspectionId]
    );
    
    let result;
    if (existingResult.rows.length > 0) {
      result = await client.query(`
        UPDATE roof_scopes SET
          roof_type = $1, shingle_type = $2, hip_ridge_profile = $3,
          pitch = $4, layers_of_shingles = $5, underlayment_type = $6,
          ridge_vent = $7, ridge_vent_linear_ft = $8, turtle_vents_count = $9,
          pipe_jacks_count = $10, rain_stacks_count = $11, satellite_dish_present = $12,
          valley_metal_present = $13, valley_metal_linear_ft = $14, decking_thickness = $15,
          decking_condition_notes = $16, other_roof_notes = $17, updated_at = NOW()
        WHERE inspection_id = $18
        RETURNING *
      `, [
        roofData.roof_type, roofData.shingle_type, roofData.hip_ridge_profile,
        roofData.pitch, roofData.layers_of_shingles, roofData.underlayment_type,
        roofData.ridge_vent, roofData.ridge_vent_linear_ft, roofData.turtle_vents_count,
        roofData.pipe_jacks_count, roofData.rain_stacks_count, roofData.satellite_dish_present,
        roofData.valley_metal_present, roofData.valley_metal_linear_ft, roofData.decking_thickness,
        roofData.decking_condition_notes, roofData.other_roof_notes, inspectionId
      ]);
    } else {
      result = await client.query(`
        INSERT INTO roof_scopes (
          inspection_id, roof_type, shingle_type, hip_ridge_profile, pitch,
          layers_of_shingles, underlayment_type, ridge_vent, ridge_vent_linear_ft,
          turtle_vents_count, pipe_jacks_count, rain_stacks_count, satellite_dish_present,
          valley_metal_present, valley_metal_linear_ft, decking_thickness,
          decking_condition_notes, other_roof_notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
        RETURNING *
      `, [
        inspectionId, roofData.roof_type, roofData.shingle_type, roofData.hip_ridge_profile,
        roofData.pitch, roofData.layers_of_shingles, roofData.underlayment_type,
        roofData.ridge_vent, roofData.ridge_vent_linear_ft, roofData.turtle_vents_count,
        roofData.pipe_jacks_count, roofData.rain_stacks_count, roofData.satellite_dish_present,
        roofData.valley_metal_present, roofData.valley_metal_linear_ft, roofData.decking_thickness,
        roofData.decking_condition_notes, roofData.other_roof_notes
      ]);
    }
    
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error saving roof scope:', error);
    res.status(500).json({ error: 'Failed to save roof scope' });
  } finally {
    client.release();
  }
});

router.post('/:inspectionId/elevation', async (req, res) => {
  const client = await pool.connect();
  try {
    const { inspectionId } = req.params;
    const elevationData = req.body;
    
    await client.query('BEGIN');
    
    const existingResult = await client.query(
      'SELECT id FROM elevation_scopes WHERE inspection_id = $1 AND side = $2',
      [inspectionId, elevationData.side]
    );
    
    let result;
    if (existingResult.rows.length > 0) {
      result = await client.query(`
        UPDATE elevation_scopes SET
          window_screens_count = $1, solar_screens_count = $2, downspouts_count = $3,
          downspouts_total_linear_ft = $4, gutters_present = $5, gutters_total_linear_ft = $6,
          siding_type = $7, siding_damage_notes = $8, other_observations = $9, updated_at = NOW()
        WHERE inspection_id = $10 AND side = $11
        RETURNING *
      `, [
        elevationData.window_screens_count, elevationData.solar_screens_count,
        elevationData.downspouts_count, elevationData.downspouts_total_linear_ft,
        elevationData.gutters_present, elevationData.gutters_total_linear_ft,
        elevationData.siding_type, elevationData.siding_damage_notes,
        elevationData.other_observations, inspectionId, elevationData.side
      ]);
    } else {
      result = await client.query(`
        INSERT INTO elevation_scopes (
          inspection_id, side, window_screens_count, solar_screens_count,
          downspouts_count, downspouts_total_linear_ft, gutters_present,
          gutters_total_linear_ft, siding_type, siding_damage_notes, other_observations
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *
      `, [
        inspectionId, elevationData.side, elevationData.window_screens_count,
        elevationData.solar_screens_count, elevationData.downspouts_count,
        elevationData.downspouts_total_linear_ft, elevationData.gutters_present,
        elevationData.gutters_total_linear_ft, elevationData.siding_type,
        elevationData.siding_damage_notes, elevationData.other_observations
      ]);
    }
    
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error saving elevation scope:', error);
    res.status(500).json({ error: 'Failed to save elevation scope' });
  } finally {
    client.release();
  }
});

router.post('/:inspectionId/fence', async (req, res) => {
  const client = await pool.connect();
  try {
    const { inspectionId } = req.params;
    const { fenceData, sections } = req.body;
    
    await client.query('BEGIN');
    
    const existingResult = await client.query(
      'SELECT id FROM fence_scopes WHERE inspection_id = $1',
      [inspectionId]
    );
    
    let fenceResult;
    if (existingResult.rows.length > 0) {
      const fenceId = existingResult.rows[0].id;
      fenceResult = await client.query(`
        UPDATE fence_scopes SET
          height_ft = $1, needs_stain_or_paint = $2, paint_or_stain_both_sides = $3,
          overall_notes = $4, updated_at = NOW()
        WHERE id = $5
        RETURNING *
      `, [
        fenceData.height_ft, fenceData.needs_stain_or_paint,
        fenceData.paint_or_stain_both_sides, fenceData.overall_notes, fenceId
      ]);
      
      await client.query('DELETE FROM fence_sections WHERE fence_scope_id = $1', [fenceId]);
    } else {
      fenceResult = await client.query(`
        INSERT INTO fence_scopes (
          inspection_id, height_ft, needs_stain_or_paint,
          paint_or_stain_both_sides, overall_notes
        ) VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `, [
        inspectionId, fenceData.height_ft, fenceData.needs_stain_or_paint,
        fenceData.paint_or_stain_both_sides, fenceData.overall_notes
      ]);
    }
    
    const fenceId = fenceResult.rows[0].id;
    const insertedSections = [];
    
    for (const section of sections || []) {
      const sectionResult = await client.query(`
        INSERT INTO fence_sections (fence_scope_id, section_label, length_ft, notes)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `, [fenceId, section.section_label, section.length_ft, section.notes]);
      insertedSections.push(sectionResult.rows[0]);
    }
    
    await client.query('COMMIT');
    res.json({ fence: fenceResult.rows[0], sections: insertedSections });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error saving fence scope:', error);
    res.status(500).json({ error: 'Failed to save fence scope' });
  } finally {
    client.release();
  }
});

router.post('/:inspectionId/misc', async (req, res) => {
  try {
    const { inspectionId } = req.params;
    const miscData = req.body;
    
    const result = await pool.query(`
      INSERT INTO misc_scopes (
        inspection_id, item_name, description, quantity, unit, notes
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [
      inspectionId, miscData.item_name, miscData.description,
      miscData.quantity, miscData.unit, miscData.notes
    ]);
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error adding misc item:', error);
    res.status(500).json({ error: 'Failed to add misc item' });
  }
});

router.delete('/:inspectionId/misc/:miscId', async (req, res) => {
  try {
    const { miscId } = req.params;
    
    await pool.query('DELETE FROM misc_scopes WHERE id = $1', [miscId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting misc item:', error);
    res.status(500).json({ error: 'Failed to delete misc item' });
  }
});

router.get('/:inspectionId/complete', async (req, res) => {
  try {
    const { inspectionId } = req.params;
    
    const [roofResult, elevationsResult, fenceResult, sectionsResult, miscResult] = await Promise.all([
      pool.query('SELECT * FROM roof_scopes WHERE inspection_id = $1', [inspectionId]),
      pool.query('SELECT * FROM elevation_scopes WHERE inspection_id = $1 ORDER BY CASE side WHEN \'front\' THEN 1 WHEN \'right\' THEN 2 WHEN \'rear\' THEN 3 WHEN \'left\' THEN 4 END', [inspectionId]),
      pool.query('SELECT * FROM fence_scopes WHERE inspection_id = $1', [inspectionId]),
      pool.query(`
        SELECT fs.* FROM fence_sections fs
        JOIN fence_scopes f ON fs.fence_scope_id = f.id
        WHERE f.inspection_id = $1
        ORDER BY fs.id
      `, [inspectionId]),
      pool.query('SELECT * FROM misc_scopes WHERE inspection_id = $1', [inspectionId])
    ]);
    
    res.json({
      roof: roofResult.rows[0] || null,
      elevations: elevationsResult.rows,
      fence: fenceResult.rows[0] || null,
      fenceSections: sectionsResult.rows,
      misc: miscResult.rows
    });
  } catch (error) {
    console.error('Error fetching inspection scopes:', error);
    res.status(500).json({ error: 'Failed to fetch inspection scopes' });
  }
});

router.post('/:inspectionId/finalize', async (req, res) => {
  try {
    const { inspectionId } = req.params;
    
    const result = await pool.query(`
      UPDATE inspections
      SET status = 'completed', completed_date = NOW(), updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, [inspectionId]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error finalizing inspection:', error);
    res.status(500).json({ error: 'Failed to finalize inspection' });
  }
});

export function generateEstimatePayloadFromInspection(inspectionData) {
  const lineItems = [];
  
  if (inspectionData.roof) {
    const roof = inspectionData.roof;
    
    lineItems.push({
      category: 'Roof',
      item: `${roof.roof_type || 'Standard'} Shingles - ${roof.shingle_type || 'Architectural'}`,
      quantity: 1,
      unit: 'sq',
      notes: `Pitch: ${roof.pitch || 'N/A'}, Layers: ${roof.layers_of_shingles || 1}`
    });
    
    if (roof.ridge_vent && roof.ridge_vent_linear_ft) {
      lineItems.push({
        category: 'Roof',
        item: 'Ridge Vent',
        quantity: roof.ridge_vent_linear_ft,
        unit: 'lf',
        notes: roof.hip_ridge_profile || ''
      });
    }
    
    if (roof.turtle_vents_count) {
      lineItems.push({
        category: 'Roof',
        item: 'Turtle Vents',
        quantity: roof.turtle_vents_count,
        unit: 'ea'
      });
    }
    
    if (roof.pipe_jacks_count) {
      lineItems.push({
        category: 'Roof',
        item: 'Pipe Jacks',
        quantity: roof.pipe_jacks_count,
        unit: 'ea'
      });
    }
    
    if (roof.valley_metal_present && roof.valley_metal_linear_ft) {
      lineItems.push({
        category: 'Roof',
        item: 'Valley Metal',
        quantity: roof.valley_metal_linear_ft,
        unit: 'lf'
      });
    }
  }
  
  if (inspectionData.elevations) {
    inspectionData.elevations.forEach(elevation => {
      if (elevation.gutters_present && elevation.gutters_total_linear_ft) {
        lineItems.push({
          category: 'Exterior',
          item: `Gutters - ${elevation.side} elevation`,
          quantity: elevation.gutters_total_linear_ft,
          unit: 'lf'
        });
      }
      
      if (elevation.downspouts_total_linear_ft) {
        lineItems.push({
          category: 'Exterior',
          item: `Downspouts - ${elevation.side} elevation`,
          quantity: elevation.downspouts_total_linear_ft,
          unit: 'lf',
          notes: `${elevation.downspouts_count || 0} downspouts`
        });
      }
      
      if (elevation.window_screens_count) {
        lineItems.push({
          category: 'Exterior',
          item: `Window Screens - ${elevation.side} elevation`,
          quantity: elevation.window_screens_count,
          unit: 'ea'
        });
      }
    });
  }
  
  if (inspectionData.fence && inspectionData.fenceSections) {
    const totalFenceFt = inspectionData.fenceSections.reduce((sum, s) => sum + parseFloat(s.length_ft || 0), 0);
    const multiplier = inspectionData.fence.paint_or_stain_both_sides ? 2 : 1;
    const fenceHeight = inspectionData.fence.height_ft || 6;
    const totalSqFt = totalFenceFt * fenceHeight * multiplier;
    
    lineItems.push({
      category: 'Fence',
      item: inspectionData.fence.needs_stain_or_paint ? 'Fence Stain/Paint' : 'Fence Repair',
      quantity: totalSqFt,
      unit: 'sqft',
      notes: `${totalFenceFt} lf × ${fenceHeight} ft ${inspectionData.fence.paint_or_stain_both_sides ? '× 2 sides' : ''}`
    });
  }
  
  if (inspectionData.misc) {
    inspectionData.misc.forEach(item => {
      lineItems.push({
        category: 'Miscellaneous',
        item: item.item_name,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        notes: item.notes
      });
    });
  }
  
  return {
    inspection_id: inspectionData.inspection?.id,
    appraisal_id: inspectionData.inspection?.appraisal_id,
    line_items: lineItems,
    total_items: lineItems.length
  };
}

export default router;
