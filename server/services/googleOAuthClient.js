import { google } from 'googleapis';
import { pool } from '../db.js';

export async function getGoogleOAuthClient() {
  const result = await pool.query(`
    SELECT access_token, refresh_token, expiry_date 
    FROM google_oauth_tokens 
    WHERE id = 1
  `);

  if (result.rows.length === 0 || result.rows[0].access_token === 'placeholder') {
    throw new Error('Google account not connected. Please connect your Google account in Settings.');
  }

  const tokens = result.rows[0];
  
  const redirectUri = process.env.REPLIT_DEV_DOMAIN 
    ? `https://${process.env.REPLIT_DEV_DOMAIN}/api/auth/google/callback`
    : 'http://localhost:5000/api/auth/google/callback';

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );

  oauth2Client.setCredentials({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expiry_date: tokens.expiry_date
  });

  oauth2Client.on('tokens', async (newTokens) => {
    if (newTokens.refresh_token) {
      await pool.query(`
        UPDATE google_oauth_tokens
        SET access_token = $1,
            refresh_token = $2,
            expiry_date = $3,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = 1
      `, [newTokens.access_token, newTokens.refresh_token, newTokens.expiry_date]);
    } else {
      await pool.query(`
        UPDATE google_oauth_tokens
        SET access_token = $1,
            expiry_date = $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = 1
      `, [newTokens.access_token, newTokens.expiry_date]);
    }
  });

  return oauth2Client;
}

export async function getGmailClient() {
  const oauth2Client = await getGoogleOAuthClient();
  return google.gmail({ version: 'v1', auth: oauth2Client });
}

export async function getCalendarClient() {
  const oauth2Client = await getGoogleOAuthClient();
  return google.calendar({ version: 'v3', auth: oauth2Client });
}
