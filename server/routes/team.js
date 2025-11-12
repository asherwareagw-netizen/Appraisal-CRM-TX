import express from 'express';
import crypto from 'crypto';
import { pool } from '../db.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

function requireRole(allowedRoles) {
  return async (req, res, next) => {
    try {
      const result = await pool.query(`
        SELECT role FROM organization_users
        WHERE organization_id = $1 AND user_id = $2
      `, [req.user.organization_id, req.user.id]);
      
      if (result.rows.length === 0) {
        return res.status(403).json({ error: 'Not a member of this organization' });
      }
      
      const userRole = result.rows[0].role;
      if (!allowedRoles.includes(userRole)) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
      
      req.userRole = userRole;
      next();
    } catch (error) {
      console.error('Error checking role:', error);
      res.status(500).json({ error: 'Permission check failed' });
    }
  };
}

router.post('/invite', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { email, role, appraisal_ids } = req.body;
    
    if (!email || !role) {
      return res.status(400).json({ error: 'Email and role are required' });
    }
    
    if (!['admin', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be admin or user' });
    }
    
    const existingUser = await pool.query(`
      SELECT u.id FROM users u
      JOIN organization_users ou ON u.id = ou.user_id
      WHERE u.email = $1 AND ou.organization_id = $2
    `, [email, req.user.organization_id]);
    
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User already a member of this organization' });
    }
    
    const existingInvite = await pool.query(`
      SELECT id FROM user_invitations
      WHERE email = $1 AND organization_id = $2 AND accepted_at IS NULL
    `, [email, req.user.organization_id]);
    
    if (existingInvite.rows.length > 0) {
      return res.status(400).json({ error: 'Invitation already pending for this email' });
    }
    
    const inviteToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    
    const appraisalIdsJson = (role === 'user' && appraisal_ids && appraisal_ids.length > 0) 
      ? JSON.stringify(appraisal_ids) 
      : null;
    
    const result = await pool.query(`
      INSERT INTO user_invitations (organization_id, email, role, invite_token, created_by, appraisal_ids, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [req.user.organization_id, email, role, inviteToken, req.user.id, appraisalIdsJson, expiresAt]);
    
    const invitation = result.rows[0];
    
    res.json({ 
      invitation,
      inviteUrl: `${process.env.REPLIT_DEV_DOMAIN || 'http://localhost:5000'}/accept-invite/${inviteToken}`
    });
  } catch (error) {
    console.error('Error creating invitation:', error);
    res.status(500).json({ error: 'Failed to create invitation' });
  }
});

router.get('/invitations', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        ui.*,
        u.first_name || ' ' || u.last_name as invited_by_name
      FROM user_invitations ui
      LEFT JOIN users u ON ui.created_by = u.id
      WHERE ui.organization_id = $1 AND ui.accepted_at IS NULL
      ORDER BY ui.created_at DESC
    `, [req.user.organization_id]);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching invitations:', error);
    res.status(500).json({ error: 'Failed to fetch invitations' });
  }
});

router.delete('/invitations/:id', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    
    await pool.query(`
      DELETE FROM user_invitations
      WHERE id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    res.json({ success: true, message: 'Invitation cancelled' });
  } catch (error) {
    console.error('Error deleting invitation:', error);
    res.status(500).json({ error: 'Failed to cancel invitation' });
  }
});

router.get('/members', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        ou.role,
        ou.created_at as joined_at,
        ou.accepted_at,
        (SELECT COUNT(*) FROM appraisal_access WHERE user_id = u.id) as appraisal_count
      FROM organization_users ou
      JOIN users u ON ou.user_id = u.id
      WHERE ou.organization_id = $1
      ORDER BY ou.role = 'owner' DESC, ou.created_at ASC
    `, [req.user.organization_id]);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching members:', error);
    res.status(500).json({ error: 'Failed to fetch team members' });
  }
});

router.put('/members/:id', requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const { role, appraisal_ids } = req.body;
    
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ error: 'Cannot modify your own role' });
    }
    
    const member = await pool.query(`
      SELECT role FROM organization_users
      WHERE user_id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (member.rows.length === 0) {
      return res.status(404).json({ error: 'Member not found' });
    }
    
    if (member.rows[0].role === 'owner') {
      return res.status(403).json({ error: 'Cannot modify owner role' });
    }
    
    if (role) {
      await pool.query(`
        UPDATE organization_users
        SET role = $1
        WHERE user_id = $2 AND organization_id = $3
      `, [role, id, req.user.organization_id]);
    }
    
    if (appraisal_ids !== undefined) {
      await pool.query(`
        DELETE FROM appraisal_access
        WHERE user_id = $1
      `, [id]);
      
      if (appraisal_ids.length > 0) {
        await pool.query(`
          INSERT INTO appraisal_access (user_id, appraisal_id, can_edit, granted_by)
          SELECT $1, unnest($2::int[]), TRUE, $3
        `, [id, appraisal_ids, req.user.id]);
      }
    }
    
    res.json({ success: true, message: 'Member updated successfully' });
  } catch (error) {
    console.error('Error updating member:', error);
    res.status(500).json({ error: 'Failed to update member' });
  }
});

router.delete('/members/:id', requireRole(['owner']), async (req, res) => {
  try {
    const { id } = req.params;
    
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ error: 'Cannot remove yourself' });
    }
    
    const member = await pool.query(`
      SELECT role FROM organization_users
      WHERE user_id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (member.rows.length === 0) {
      return res.status(404).json({ error: 'Member not found' });
    }
    
    if (member.rows[0].role === 'owner') {
      return res.status(403).json({ error: 'Cannot remove owner' });
    }
    
    await pool.query(`
      DELETE FROM organization_users
      WHERE user_id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    res.json({ success: true, message: 'Member removed successfully' });
  } catch (error) {
    console.error('Error removing member:', error);
    res.status(500).json({ error: 'Failed to remove member' });
  }
});

export default router;
