import { getSessionUser, getUserOrganizations } from '../services/authService.js';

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
        organization_id: organizations[0].id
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
