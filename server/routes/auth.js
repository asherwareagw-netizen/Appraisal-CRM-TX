import express from 'express';
import { google } from 'googleapis';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { pool } from '../db.js';
import { createUser, createOrganization, verifyPassword, createSession, deleteSession, getSessionUser } from '../services/authService.js';

const router = express.Router();

router.post('/signup', async (req, res) => {
  try {
    const { email, password, firstName, lastName, organizationName } = req.body;

    if (!email || !password || !organizationName) {
      return res.status(400).json({ error: 'Email, password, and organization name are required' });
    }

    const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const user = await createUser(email, password, firstName, lastName);

    const organization = await createOrganization(organizationName, user.id);

    const session = await createSession(user.id);

    res.cookie('session_token', session.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name
      },
      organization
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to create account' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.rows[0];

    const isValidPassword = await verifyPassword(password, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const session = await createSession(user.id);

    res.cookie('session_token', session.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });

    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to login' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const sessionToken = req.cookies?.session_token;

    if (sessionToken) {
      await deleteSession(sessionToken);
    }

    res.clearCookie('session_token');

    res.json({ success: true });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Failed to logout' });
  }
});

router.get('/me', async (req, res) => {
  try {
    const sessionToken = req.cookies?.session_token;

    if (!sessionToken) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await getSessionUser(sessionToken);

    if (!user) {
      res.clearCookie('session_token');
      return res.status(401).json({ error: 'Session expired' });
    }

    const orgsResult = await pool.query(`
      SELECT o.*, ou.role
      FROM organizations o
      JOIN organization_users ou ON o.id = ou.organization_id
      WHERE ou.user_id = $1
    `, [user.id]);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name
      },
      organization: orgsResult.rows[0] || null
    });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ error: 'Failed to get user info' });
  }
});

router.get('/accept-invite/:token', async (req, res) => {
  try {
    const { token } = req.params;
    
    const result = await pool.query(`
      SELECT ui.*, o.name as organization_name
      FROM user_invitations ui
      JOIN organizations o ON ui.organization_id = o.id
      WHERE ui.invite_token = $1 AND ui.accepted_at IS NULL AND ui.expires_at > NOW()
    `, [token]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Invitation not found or expired' });
    }
    
    const invitation = result.rows[0];
    
    res.json({
      email: invitation.email,
      organizationName: invitation.organization_name,
      role: invitation.role
    });
  } catch (error) {
    console.error('Error fetching invitation:', error);
    res.status(500).json({ error: 'Failed to fetch invitation' });
  }
});

router.post('/complete-invite', async (req, res) => {
  try {
    const { token, password, firstName, lastName } = req.body;
    
    if (!token || !password) {
      return res.status(400).json({ error: 'Token and password are required' });
    }
    
    const inviteResult = await pool.query(`
      SELECT * FROM user_invitations
      WHERE invite_token = $1 AND accepted_at IS NULL AND expires_at > NOW()
    `, [token]);
    
    if (inviteResult.rows.length === 0) {
      return res.status(404).json({ error: 'Invitation not found or expired' });
    }
    
    const invitation = inviteResult.rows[0];
    
    const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [invitation.email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }
    
    const passwordHash = await bcrypt.hash(password, 10);
    
    const userResult = await pool.query(`
      INSERT INTO users (email, password_hash, first_name, last_name)
      VALUES ($1, $2, $3, $4)
      RETURNING id, email, first_name, last_name
    `, [invitation.email, passwordHash, firstName, lastName]);
    
    const user = userResult.rows[0];
    
    await pool.query(`
      INSERT INTO organization_users (organization_id, user_id, role, invited_by, accepted_at)
      VALUES ($1, $2, $3, $4, NOW())
    `, [invitation.organization_id, user.id, invitation.role, invitation.created_by]);
    
    if (invitation.appraisal_ids && Array.isArray(invitation.appraisal_ids) && invitation.appraisal_ids.length > 0) {
      await pool.query(`
        INSERT INTO appraisal_access (user_id, appraisal_id, can_edit, granted_by)
        SELECT $1, unnest($2::int[]), TRUE, $3
      `, [user.id, invitation.appraisal_ids, invitation.created_by]);
    }
    
    await pool.query(`
      UPDATE user_invitations
      SET accepted_at = NOW()
      WHERE id = $1
    `, [invitation.id]);
    
    const session = await createSession(user.id);
    
    res.cookie('session_token', session.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000
    });
    
    res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name
      }
    });
  } catch (error) {
    console.error('Error completing invitation:', error);
    res.status(500).json({ error: 'Failed to complete invitation' });
  }
});

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events'
];

function getOAuth2Client() {
  const redirectUri = process.env.REPLIT_DEV_DOMAIN 
    ? `https://${process.env.REPLIT_DEV_DOMAIN}/api/auth/google/callback`
    : 'http://localhost:5000/api/auth/google/callback';

  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );
}

router.get('/google/url', (req, res) => {
  try {
    const oauth2Client = getOAuth2Client();
    
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: SCOPES,
      prompt: 'consent'
    });

    res.json({ authUrl });
  } catch (error) {
    console.error('Error generating auth URL:', error);
    res.status(500).json({ error: 'Failed to generate auth URL' });
  }
});

router.get('/google/callback', async (req, res) => {
  try {
    const { code } = req.query;

    if (!code) {
      return res.status(400).send('No authorization code provided');
    }

    const oauth2Client = getOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    await pool.query(`
      UPDATE google_oauth_tokens
      SET access_token = $1,
          refresh_token = $2,
          token_type = $3,
          expiry_date = $4,
          scope = $5,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `, [
      tokens.access_token,
      tokens.refresh_token || null,
      tokens.token_type || 'Bearer',
      tokens.expiry_date || null,
      tokens.scope || SCOPES.join(' ')
    ]);

    await pool.query(`
      UPDATE user_settings 
      SET gmail_connected = true, google_calendar_connected = true, updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `);

    res.send(`
      <html>
        <body>
          <h2>✅ Successfully connected!</h2>
          <p>You can close this window and return to your CRM.</p>
          <script>
            setTimeout(() => {
              window.close();
            }, 2000);
          </script>
        </body>
      </html>
    `);
  } catch (error) {
    console.error('Error in OAuth callback:', error);
    res.status(500).send(`
      <html>
        <body>
          <h2>❌ Connection failed</h2>
          <p>Error: ${error.message}</p>
          <p>Please try again.</p>
        </body>
      </html>
    `);
  }
});

router.get('/google/status', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT access_token, expiry_date FROM google_oauth_tokens WHERE id = 1
    `);

    if (result.rows.length === 0 || result.rows[0].access_token === 'placeholder') {
      return res.json({ connected: false });
    }

    const token = result.rows[0];
    const now = Date.now();
    const isExpired = token.expiry_date && token.expiry_date < now;

    res.json({ 
      connected: !isExpired,
      needsRefresh: isExpired
    });
  } catch (error) {
    console.error('Error checking auth status:', error);
    res.json({ connected: false });
  }
});

export default router;
