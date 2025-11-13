import express from 'express';
import { pool } from '../db.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.get('/', async (req, res) => {
  try {
    const status = req.query.status || 'all';
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    
    let query = `
      SELECT 
        n.id,
        n.appraisal_id,
        n.source_note_id,
        n.kind,
        n.message,
        n.is_read,
        n.created_at,
        n.read_at,
        a.property_address
      FROM notifications n
      LEFT JOIN appraisals a ON n.appraisal_id = a.id
      WHERE n.recipient_user_id = $1 AND n.organization_id = $2
    `;
    
    const params = [req.user.id, req.user.organization_id];
    
    if (status === 'unread') {
      query += ' AND n.is_read = FALSE';
    }
    
    query += ' ORDER BY n.created_at DESC LIMIT $3 OFFSET $4';
    params.push(limit, offset);
    
    const result = await pool.query(query, params);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

router.get('/unread-count', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT COUNT(*) as count
      FROM notifications
      WHERE recipient_user_id = $1 AND organization_id = $2 AND is_read = FALSE
    `, [req.user.id, req.user.organization_id]);
    
    res.json({ count: parseInt(result.rows[0].count) });
  } catch (error) {
    console.error('Error fetching unread count:', error);
    res.status(500).json({ error: 'Failed to fetch unread count' });
  }
});

router.patch('/:id/read', async (req, res) => {
  try {
    const notificationId = parseInt(req.params.id);
    
    const result = await pool.query(`
      UPDATE notifications
      SET is_read = TRUE, read_at = NOW()
      WHERE id = $1 AND recipient_user_id = $2 AND organization_id = $3
      RETURNING *
    `, [notificationId, req.user.id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

router.patch('/read-all', async (req, res) => {
  try {
    await pool.query(`
      UPDATE notifications
      SET is_read = TRUE, read_at = NOW()
      WHERE recipient_user_id = $1 AND organization_id = $2 AND is_read = FALSE
    `, [req.user.id, req.user.organization_id]);
    
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Error marking all as read:', error);
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

export default router;
