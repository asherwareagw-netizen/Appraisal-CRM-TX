import express from 'express';
import { pool } from '../db.js';
import { createCalendarEvent } from '../services/googleCalendarService.js';
import { requireAuth, requireOrganization, loadAppraisalForUser } from '../middleware/auth.js';
import { generateInspectionDocument } from '../services/inspectionDocGenerator.js';
import { generateEstimateFromInspection } from '../services/estimateGenerator.js';
import { generateAutoScopeItems, upsertAutoScopeItems } from '../services/autoScopeGenerator.js';
import { generateScopeFromDamages, upsertScopeItems } from '../services/newAutoScopeGenerator.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.get('/appraisal/:appraisalId', async (req, res) => {
  try {
    const { appraisalId } = req.params;
    
    // Check appraisal access
    const accessCheck = req.user.role === 'owner' || req.user.role === 'admin'
      ? await pool.query('SELECT id FROM appraisals WHERE id = $1 AND organization_id = $2', [appraisalId, req.user.organization_id])
      : await pool.query(`
          SELECT a.id FROM appraisals a
          INNER JOIN appraisal_access aa ON a.id = aa.appraisal_id
          WHERE a.id = $1 AND aa.user_id = $2 AND a.organization_id = $3
        `, [appraisalId, req.user.id, req.user.organization_id]);
    
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied to this appraisal' });
    }
    
    const result = await pool.query(
      'SELECT i.* FROM inspections i WHERE i.appraisal_id = $1 ORDER BY i.created_at DESC',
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
    const result = await pool.query('SELECT i.*, a.id as appraisal_id FROM inspections i JOIN appraisals a ON i.appraisal_id = a.id WHERE i.id = $1 AND a.organization_id = $2', [id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    const inspection = result.rows[0];
    
    // Check if user has access to this appraisal
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
      const accessCheck = await pool.query(`
        SELECT 1 FROM appraisal_access
        WHERE user_id = $1 AND appraisal_id = $2
      `, [req.user.id, inspection.appraisal_id]);
      
      if (accessCheck.rows.length === 0) {
        return res.status(403).json({ error: 'Access denied to this inspection' });
      }
    }
    
    res.json(inspection);
  } catch (error) {
    console.error('Error fetching inspection:', error);
    res.status(500).json({ error: 'Failed to fetch inspection' });
  }
});

router.post('/', loadAppraisalForUser, async (req, res) => {
  try {
    if (!req.canEdit) {
      return res.status(403).json({ error: 'You do not have edit permission for this appraisal' });
    }
    
    const {
      appraisal_id,
      scheduled_date,
      inspector_name,
      notes
    } = req.body;
    
    const appraisalResult = await pool.query(`
      SELECT a.*, c.first_name, c.last_name, a.property_address, a.property_city, a.property_state, a.property_zip
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE a.id = $1
    `, [appraisal_id]);
    
    const appraisal = appraisalResult.rows[0];
    
    let googleCalendarEventId = null;
    
    try {
      const startTime = new Date(scheduled_date);
      const endTime = new Date(startTime);
      endTime.setHours(endTime.getHours() + 2);
      endTime.setMinutes(endTime.getMinutes() + 30);
      
      const calendarResult = await createCalendarEvent({
        userId: req.user.id,
        summary: `Inspection: ${appraisal.property_address}`,
        description: `Property Inspection\n\nInsured: ${appraisal.first_name} ${appraisal.last_name}\nInspector: ${inspector_name}\nNotes: ${notes || 'N/A'}`,
        location: `${appraisal.property_address}, ${appraisal.property_city}, ${appraisal.property_state} ${appraisal.property_zip}`,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString()
      });
      
      if (calendarResult.success) {
        googleCalendarEventId = calendarResult.eventId;
      }
    } catch (calendarError) {
      console.error('Google Calendar sync failed:', calendarError);
    }
    
    const result = await pool.query(`
      INSERT INTO inspections (appraisal_id, scheduled_date, inspector_name, notes, status, google_calendar_event_id)
      VALUES ($1, $2, $3, $4, 'scheduled', $5)
      RETURNING *
    `, [appraisal_id, scheduled_date, inspector_name, notes, googleCalendarEventId]);
    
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
    
    const currentInspection = await pool.query(
      'SELECT i.*, a.id as appraisal_id FROM inspections i JOIN appraisals a ON i.appraisal_id = a.id WHERE i.id = $1 AND a.organization_id = $2',
      [id, req.user.organization_id]
    );
    
    if (currentInspection.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    const inspection = currentInspection.rows[0];
    
    // Check if inspection is locked
    if (inspection.is_locked) {
      return res.status(403).json({ error: 'This inspection is locked. Please unlock it first using the password.' });
    }
    
    // Check if user has edit permission for this appraisal
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
      const accessCheck = await pool.query(`
        SELECT can_edit FROM appraisal_access
        WHERE user_id = $1 AND appraisal_id = $2
      `, [req.user.id, inspection.appraisal_id]);
      
      if (accessCheck.rows.length === 0 || !accessCheck.rows[0].can_edit) {
        return res.status(403).json({ error: 'You do not have edit permission for this inspection' });
      }
    }
    
    const result = await pool.query(`
      UPDATE inspections
      SET inspection_data = $1, status = $2, completed_date = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `, [JSON.stringify(inspection_data), status, completed_date, id]);
    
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

router.post('/:id/generate-report', async (req, res) => {
  try {
    const { id } = req.params;
    
    const inspection = await pool.query(`
      SELECT i.*, a.id as appraisal_id 
      FROM inspections i 
      JOIN appraisals a ON i.appraisal_id = a.id 
      WHERE i.id = $1 AND a.organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (inspection.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
      const accessCheck = await pool.query(`
        SELECT 1 FROM appraisal_access
        WHERE user_id = $1 AND appraisal_id = $2
      `, [req.user.id, inspection.rows[0].appraisal_id]);
      
      if (accessCheck.rows.length === 0) {
        return res.status(403).json({ error: 'Access denied to this inspection' });
      }
    }
    
    const result = await generateInspectionDocument(id);
    res.json(result);
  } catch (error) {
    console.error('Error generating inspection report:', error);
    res.status(500).json({ error: 'Failed to generate inspection report' });
  }
});

router.post('/:id/unlock', async (req, res) => {
  try {
    const { id } = req.params;
    const { password } = req.body;
    
    const UNLOCK_PASSWORD = '1111';
    
    if (password !== UNLOCK_PASSWORD) {
      return res.status(401).json({ error: 'Incorrect password' });
    }
    
    const inspection = await pool.query(`
      SELECT i.*, a.id as appraisal_id 
      FROM inspections i 
      JOIN appraisals a ON i.appraisal_id = a.id 
      WHERE i.id = $1 AND a.organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (inspection.rows.length === 0) {
      return res.status(404).json({ error: 'Inspection not found' });
    }
    
    await pool.query(`
      UPDATE inspections
      SET is_locked = FALSE, updated_at = NOW()
      WHERE id = $1
    `, [id]);
    
    res.json({ success: true, message: 'Inspection unlocked successfully' });
  } catch (error) {
    console.error('Error unlocking inspection:', error);
    res.status(500).json({ error: 'Failed to unlock inspection' });
  }
});

router.post('/:id/finalize', async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    
    // Begin transaction BEFORE locking to hold the lock during entire finalization
    await client.query('BEGIN');
    
    // Lock the inspection row to prevent concurrent finalization
    const inspection = await client.query(`
      SELECT i.*, a.id as appraisal_id 
      FROM inspections i 
      JOIN appraisals a ON i.appraisal_id = a.id 
      WHERE i.id = $1 AND a.organization_id = $2
      FOR UPDATE OF i
    `, [id, req.user.organization_id]);
    
    if (inspection.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Inspection not found' });
    }

    // Prevent duplicate finalization
    if (inspection.rows[0].status === 'completed' && inspection.rows[0].is_locked) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Inspection is already finalized and locked' });
    }
    
    if (req.user.role !== 'owner' && req.user.role !== 'admin') {
      const accessCheck = await client.query(`
        SELECT can_edit FROM appraisal_access
        WHERE user_id = $1 AND appraisal_id = $2
      `, [req.user.id, inspection.rows[0].appraisal_id]);
      
      if (accessCheck.rows.length === 0 || !accessCheck.rows[0].can_edit) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'You do not have edit permission for this inspection' });
      }
    }
    
    try {
      // Try new damage-based scope generation first
      const newScopeItems = await generateScopeFromDamages(id, client);
      
      if (newScopeItems.length > 0) {
        await upsertScopeItems(id, newScopeItems, client);
        console.log(`Auto-generated ${newScopeItems.length} scope items from inspection damages`);
      } else {
        // Fall back to legacy questionnaire-based generation
        const inspectionData = inspection.rows[0].inspection_data || {};
        const autoScopeItems = await generateAutoScopeItems(id, inspectionData, client);
        
        if (autoScopeItems.length > 0) {
          await upsertAutoScopeItems(id, autoScopeItems, client);
          console.log(`Auto-generated ${autoScopeItems.length} scope items from inspection questionnaire (legacy)`);
        }
      }
      
      // Generate inspection document (pass client to participate in transaction)
      await generateInspectionDocument(id, client);
      
      // Generate estimate from scope items if any exist (ON CONFLICT handles duplicates)
      const estimate = await generateEstimateFromInspection(id, req.user.id, client);
      
      if (estimate) {
        console.log(`Auto-generated estimate ${estimate.id} for inspection ${id}`);
      }
      
      const result = await client.query(`
        UPDATE inspections
        SET status = 'completed', completed_date = NOW(), is_locked = TRUE, updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `, [id]);
      
      await client.query('COMMIT');
      res.json(result.rows[0]);
    } catch (genError) {
      await client.query('ROLLBACK');
      console.error('Error generating inspection document or estimate:', genError);
      return res.status(500).json({ error: 'Failed to generate inspection report or estimate. Please try again or generate it manually from the summary page.' });
    }
  } catch (error) {
    // Defensive rollback in case of any pre-inner error
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Error rolling back transaction:', rollbackError);
    }
    console.error('Error finalizing inspection:', error);
    res.status(500).json({ error: 'Failed to finalize inspection' });
  } finally {
    client.release();
  }
});

export default router;
