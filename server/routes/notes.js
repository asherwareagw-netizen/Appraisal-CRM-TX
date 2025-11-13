import express from 'express';
import { pool } from '../db.js';
import { requireAuth, requireOrganization, loadAppraisalForUser } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

function parseMentions(body) {
  const mentionRegex = /@user-(\d+)/g;
  const matches = [];
  let match;
  
  while ((match = mentionRegex.exec(body)) !== null) {
    const userId = parseInt(match[1]);
    if (!isNaN(userId) && !matches.includes(userId)) {
      matches.push(userId);
    }
  }
  
  return matches;
}

async function createNotifications(client, noteId, appraisalId, organizationId, authorId, mentionedUserIds) {
  if (mentionedUserIds.length === 0) return;
  
  const authorResult = await client.query(
    'SELECT first_name, last_name FROM users WHERE id = $1',
    [authorId]
  );
  const authorName = authorResult.rows[0] 
    ? `${authorResult.rows[0].first_name} ${authorResult.rows[0].last_name}` 
    : 'Someone';
  
  const appraisalResult = await client.query(
    'SELECT property_address FROM appraisals WHERE id = $1',
    [appraisalId]
  );
  const propertyAddress = appraisalResult.rows[0]?.property_address || 'an appraisal';
  
  for (const userId of mentionedUserIds) {
    if (userId === authorId) continue;
    
    const message = `${authorName} mentioned you in a note on ${propertyAddress}`;
    
    await client.query(`
      INSERT INTO notifications (organization_id, recipient_user_id, appraisal_id, source_note_id, kind, message)
      VALUES ($1, $2, $3, $4, 'mention', $5)
    `, [organizationId, userId, appraisalId, noteId, message]);
    
    await client.query(`
      INSERT INTO note_mentions (note_id, mentioned_user_id)
      VALUES ($1, $2)
    `, [noteId, userId]);
  }
}

router.post('/appraisals/:id/notes', loadAppraisalForUser, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const appraisalId = parseInt(req.params.id);
    const { body } = req.body;
    
    if (!body || !body.trim()) {
      return res.status(400).json({ error: 'Note body is required' });
    }
    
    if (!req.canEdit) {
      return res.status(403).json({ error: 'You do not have permission to add notes to this appraisal' });
    }
    
    await client.query('BEGIN');
    
    const noteResult = await client.query(`
      INSERT INTO notes (appraisal_id, organization_id, author_id, body)
      VALUES ($1, $2, $3, $4)
      RETURNING id, appraisal_id, organization_id, author_id, body, created_at, updated_at
    `, [appraisalId, req.user.organization_id, req.user.id, body]);
    
    const note = noteResult.rows[0];
    
    const mentionedUserIds = parseMentions(body);
    await createNotifications(client, note.id, appraisalId, req.user.organization_id, req.user.id, mentionedUserIds);
    
    await client.query('COMMIT');
    
    const authorResult = await pool.query(
      'SELECT first_name, last_name, email FROM users WHERE id = $1',
      [req.user.id]
    );
    
    res.json({
      ...note,
      author: authorResult.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating note:', error);
    res.status(500).json({ error: 'Failed to create note' });
  } finally {
    client.release();
  }
});

router.get('/appraisals/:id/notes', loadAppraisalForUser, async (req, res) => {
  try {
    const appraisalId = parseInt(req.params.id);
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    
    const result = await pool.query(`
      SELECT 
        n.id,
        n.appraisal_id,
        n.body,
        n.created_at,
        n.updated_at,
        u.id as author_id,
        u.first_name,
        u.last_name,
        u.email
      FROM notes n
      LEFT JOIN users u ON n.author_id = u.id
      WHERE n.appraisal_id = $1
      ORDER BY n.created_at DESC
      LIMIT $2 OFFSET $3
    `, [appraisalId, limit, offset]);
    
    const notes = result.rows.map(row => ({
      id: row.id,
      appraisal_id: row.appraisal_id,
      body: row.body,
      created_at: row.created_at,
      updated_at: row.updated_at,
      author: {
        id: row.author_id,
        first_name: row.first_name,
        last_name: row.last_name,
        email: row.email
      }
    }));
    
    res.json(notes);
  } catch (error) {
    console.error('Error fetching notes:', error);
    res.status(500).json({ error: 'Failed to fetch notes' });
  }
});

router.get('/dashboard/recent-notes', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 20;
    
    const result = await pool.query(`
      SELECT 
        n.id,
        n.appraisal_id,
        n.body,
        n.created_at,
        a.property_address,
        u.first_name,
        u.last_name,
        u.email
      FROM notes n
      LEFT JOIN users u ON n.author_id = u.id
      LEFT JOIN appraisals a ON n.appraisal_id = a.id
      WHERE n.organization_id = $1
      ORDER BY n.created_at DESC
      LIMIT $2
    `, [req.user.organization_id, limit]);
    
    const notes = result.rows.map(row => ({
      id: row.id,
      appraisal_id: row.appraisal_id,
      body: row.body.substring(0, 150) + (row.body.length > 150 ? '...' : ''),
      created_at: row.created_at,
      property_address: row.property_address,
      author: {
        first_name: row.first_name,
        last_name: row.last_name,
        email: row.email
      }
    }));
    
    res.json(notes);
  } catch (error) {
    console.error('Error fetching recent notes:', error);
    res.status(500).json({ error: 'Failed to fetch recent notes' });
  }
});

export default router;
