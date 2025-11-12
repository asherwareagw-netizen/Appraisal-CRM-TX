import express from 'express';
import { pool } from '../db.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.get('/availability', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM inspection_availability 
      WHERE is_active = true AND organization_id = $1
      ORDER BY day_of_week, start_time
    `, [req.user.organization_id]);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching availability:', error);
    res.status(500).json({ error: 'Failed to fetch availability' });
  }
});

router.post('/availability', async (req, res) => {
  try {
    const { day_of_week, start_time, end_time } = req.body;
    
    if (day_of_week < 0 || day_of_week > 6) {
      return res.status(400).json({ error: 'Invalid day of week (0-6)' });
    }
    
    const [startHour, startMinute] = start_time.split(':').map(Number);
    const [endHour, endMinute] = end_time.split(':').map(Number);
    const durationMinutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
    
    if (durationMinutes < 150) {
      return res.status(400).json({ 
        error: 'Availability block must be at least 2.5 hours (150 minutes) long to accommodate inspections' 
      });
    }
    
    const result = await pool.query(`
      INSERT INTO inspection_availability (day_of_week, start_time, end_time, organization_id)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [day_of_week, start_time, end_time, req.user.organization_id]);
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error creating availability:', error);
    res.status(500).json({ error: 'Failed to create availability block' });
  }
});

router.put('/availability/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { day_of_week, start_time, end_time, is_active } = req.body;
    
    if (start_time && end_time) {
      const [startHour, startMinute] = start_time.split(':').map(Number);
      const [endHour, endMinute] = end_time.split(':').map(Number);
      const durationMinutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
      
      if (durationMinutes < 150) {
        return res.status(400).json({ 
          error: 'Availability block must be at least 2.5 hours (150 minutes) long to accommodate inspections' 
        });
      }
    }
    
    const result = await pool.query(`
      UPDATE inspection_availability 
      SET day_of_week = COALESCE($1, day_of_week),
          start_time = COALESCE($2, start_time),
          end_time = COALESCE($3, end_time),
          is_active = COALESCE($4, is_active),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $5 AND organization_id = $6
      RETURNING *
    `, [day_of_week, start_time, end_time, is_active, id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Availability block not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating availability:', error);
    res.status(500).json({ error: 'Failed to update availability block' });
  }
});

router.delete('/availability/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    await pool.query('DELETE FROM inspection_availability WHERE id = $1 AND organization_id = $2', [id, req.user.organization_id]);
    
    res.json({ success: true, message: 'Availability block deleted' });
  } catch (error) {
    console.error('Error deleting availability:', error);
    res.status(500).json({ error: 'Failed to delete availability block' });
  }
});

router.get('/available-slots', async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    
    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'start_date and end_date are required' });
    }
    
    const availabilityBlocks = await pool.query(`
      SELECT * FROM inspection_availability 
      WHERE is_active = true 
      ORDER BY day_of_week, start_time
    `);
    
    const bookedInspections = await pool.query(`
      SELECT scheduled_date 
      FROM inspections 
      WHERE scheduled_date BETWEEN $1 AND $2
        AND status != 'cancelled'
    `, [start_date, end_date]);
    
    const bookedSlots = new Set(
      bookedInspections.rows.map(r => r.scheduled_date.toISOString())
    );
    
    const availableSlots = [];
    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    
    for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {
      const dayOfWeek = date.getDay();
      
      const blocksForDay = availabilityBlocks.rows.filter(b => b.day_of_week === dayOfWeek);
      
      for (const block of blocksForDay) {
        const blockStartTime = new Date(date);
        const [startHour, startMinute] = block.start_time.split(':');
        blockStartTime.setHours(parseInt(startHour), parseInt(startMinute), 0, 0);
        
        const blockEndTime = new Date(date);
        const [endHour, endMinute] = block.end_time.split(':');
        blockEndTime.setHours(parseInt(endHour), parseInt(endMinute), 0, 0);
        
        let currentSlotStart = new Date(blockStartTime);
        
        while (currentSlotStart < blockEndTime) {
          const currentSlotEnd = new Date(currentSlotStart);
          currentSlotEnd.setHours(currentSlotEnd.getHours() + 2);
          currentSlotEnd.setMinutes(currentSlotEnd.getMinutes() + 30);
          
          if (currentSlotEnd <= blockEndTime && !bookedSlots.has(currentSlotStart.toISOString())) {
            availableSlots.push({
              start: new Date(currentSlotStart),
              end: new Date(currentSlotEnd),
              day_of_week: dayOfWeek,
              block_id: block.id
            });
          }
          
          currentSlotStart.setHours(currentSlotStart.getHours() + 2);
          currentSlotStart.setMinutes(currentSlotStart.getMinutes() + 30);
        }
      }
    }
    
    res.json(availableSlots);
  } catch (error) {
    console.error('Error calculating available slots:', error);
    res.status(500).json({ error: 'Failed to calculate available slots' });
  }
});

export default router;
