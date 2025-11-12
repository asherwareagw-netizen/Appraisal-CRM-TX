import express from 'express';
import { google } from 'googleapis';
import { pool } from '../db.js';

const router = express.Router();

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
