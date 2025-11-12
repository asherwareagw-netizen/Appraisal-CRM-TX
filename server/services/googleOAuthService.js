import { google } from 'googleapis';
import crypto from 'crypto';
import { pool } from '../db.js';

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email'
];

function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.REPLIT_DEV_DOMAIN 
    ? `https://${process.env.REPLIT_DEV_DOMAIN}/api/google/callback`
    : 'http://localhost:5000/api/google/callback';

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export async function getAuthUrl(userId) {
  const oauth2Client = getOAuth2Client();
  
  const stateToken = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + 10);
  
  await pool.query(`
    INSERT INTO google_oauth_states (state_token, user_id, expires_at)
    VALUES ($1, $2, $3)
  `, [stateToken, userId, expiresAt]);
  
  await pool.query(`
    DELETE FROM google_oauth_states 
    WHERE expires_at < NOW()
  `);
  
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    state: stateToken,
    prompt: 'consent'
  });
}

export async function validateAndGetUserFromState(stateToken) {
  const result = await pool.query(`
    SELECT user_id FROM google_oauth_states 
    WHERE state_token = $1 AND expires_at > NOW()
  `, [stateToken]);
  
  if (result.rows.length === 0) {
    throw new Error('Invalid or expired state token');
  }
  
  await pool.query(`
    DELETE FROM google_oauth_states WHERE state_token = $1
  `, [stateToken]);
  
  return result.rows[0].user_id;
}

export async function handleCallback(code, stateToken) {
  const userId = await validateAndGetUserFromState(stateToken);
  const oauth2Client = getOAuth2Client();
  
  const { tokens } = await oauth2Client.getToken(code);
  
  oauth2Client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const { data } = await oauth2.userinfo.get();
  
  const expiresAt = tokens.expiry_date ? new Date(tokens.expiry_date) : null;
  
  await pool.query(`
    INSERT INTO user_google_connections 
    (user_id, access_token, refresh_token, token_type, expires_at, scope, connected_email, gmail_enabled, calendar_enabled)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (user_id) 
    DO UPDATE SET 
      access_token = EXCLUDED.access_token,
      refresh_token = COALESCE(EXCLUDED.refresh_token, user_google_connections.refresh_token),
      token_type = EXCLUDED.token_type,
      expires_at = EXCLUDED.expires_at,
      scope = EXCLUDED.scope,
      connected_email = EXCLUDED.connected_email,
      gmail_enabled = TRUE,
      calendar_enabled = TRUE,
      updated_at = CURRENT_TIMESTAMP
  `, [
    userId,
    tokens.access_token,
    tokens.refresh_token,
    tokens.token_type,
    expiresAt,
    tokens.scope,
    data.email,
    true,
    true
  ]);
  
  return { email: data.email };
}

export async function getUserGoogleConnection(userId) {
  const result = await pool.query(
    'SELECT * FROM user_google_connections WHERE user_id = $1',
    [userId]
  );
  
  return result.rows[0] || null;
}

export async function refreshAccessToken(userId) {
  const connection = await getUserGoogleConnection(userId);
  
  if (!connection || !connection.refresh_token) {
    throw new Error('No refresh token available');
  }
  
  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({
    refresh_token: connection.refresh_token
  });
  
  const { credentials } = await oauth2Client.refreshAccessToken();
  const expiresAt = credentials.expiry_date ? new Date(credentials.expiry_date) : null;
  
  await pool.query(`
    UPDATE user_google_connections 
    SET access_token = $1, expires_at = $2, updated_at = CURRENT_TIMESTAMP
    WHERE user_id = $3
  `, [credentials.access_token, expiresAt, userId]);
  
  return credentials.access_token;
}

export async function getValidAccessToken(userId) {
  const connection = await getUserGoogleConnection(userId);
  
  if (!connection) {
    throw new Error('User has not connected Google account');
  }
  
  const now = new Date();
  if (connection.expires_at && new Date(connection.expires_at) > now) {
    return connection.access_token;
  }
  
  return refreshAccessToken(userId);
}

export async function getGmailClient(userId) {
  const accessToken = await getValidAccessToken(userId);
  
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({ access_token: accessToken });
  
  return google.gmail({ version: 'v1', auth: oauth2Client });
}

export async function getCalendarClient(userId) {
  const accessToken = await getValidAccessToken(userId);
  
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({ access_token: accessToken });
  
  return google.calendar({ version: 'v3', auth: oauth2Client });
}

export async function disconnectGoogle(userId) {
  await pool.query('DELETE FROM user_google_connections WHERE user_id = $1', [userId]);
}
