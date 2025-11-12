import { getSessionUser, getUserOrganizations } from '../services/authService.js';
import { pool } from '../db.js';

export async function authMiddleware(req, res, next) {
  try {
    const sessionToken = req.cookies?.session_token;

    if (!sessionToken) {
      req.user = null;
      req.organization = null;
      return next();
    }

    const user = await getSessionUser(sessionToken);

    if (!user) {
      res.clearCookie('session_token');
      req.user = null;
      req.organization = null;
      return next();
    }

    const organizations = await getUserOrganizations(user.id);

    req.userOrganizations = organizations;

    if (organizations.length > 0) {
      req.organization = organizations[0];
      req.user = {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        organization_id: organizations[0].id,
        role: organizations[0].role
      };
    } else {
      req.user = {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name
      };
    }

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    req.user = null;
    req.organization = null;
    next();
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

export function requireOrganization(req, res, next) {
  if (!req.organization) {
    return res.status(403).json({ error: 'Organization membership required' });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.organization || req.organization.role !== 'admin') {
    return res.status(403).json({ error: 'Admin role required' });
  }
  next();
}

export function requireRole(allowedRoles) {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.role) {
        return res.status(403).json({ error: 'Not a member of any organization' });
      }
      
      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
      
      next();
    } catch (error) {
      console.error('Error checking role:', error);
      res.status(500).json({ error: 'Permission check failed' });
    }
  };
}

export async function loadAppraisalForUser(req, res, next) {
  try {
    const appraisalId = req.params.id || req.body.appraisal_id;
    
    if (!appraisalId) {
      return res.status(400).json({ error: 'Appraisal ID required' });
    }
    
    if (req.user.role === 'owner' || req.user.role === 'admin') {
      const result = await pool.query(`
        SELECT * FROM appraisals
        WHERE id = $1 AND organization_id = $2
      `, [appraisalId, req.user.organization_id]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Appraisal not found' });
      }
      
      req.appraisal = result.rows[0];
      req.canEdit = true;
      req.canManageAccess = true;
      return next();
    }
    
    const result = await pool.query(`
      SELECT a.*, aa.can_edit
      FROM appraisals a
      INNER JOIN appraisal_access aa ON a.id = aa.appraisal_id
      WHERE a.id = $1 AND aa.user_id = $2 AND a.organization_id = $3
    `, [appraisalId, req.user.id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied to this appraisal' });
    }
    
    req.appraisal = result.rows[0];
    req.canEdit = result.rows[0].can_edit;
    req.canManageAccess = false;
    next();
  } catch (error) {
    console.error('Error loading appraisal for user:', error);
    res.status(500).json({ error: 'Failed to load appraisal' });
  }
}

export async function getUserAppraisalsQuery(userId, organizationId, role) {
  if (role === 'owner' || role === 'admin') {
    return {
      query: 'SELECT * FROM appraisals WHERE organization_id = $1 ORDER BY created_at DESC',
      params: [organizationId]
    };
  }
  
  return {
    query: `
      SELECT a.*
      FROM appraisals a
      INNER JOIN appraisal_access aa ON a.id = aa.appraisal_id
      WHERE aa.user_id = $1 AND a.organization_id = $2
      ORDER BY a.created_at DESC
    `,
    params: [userId, organizationId]
  };
}
