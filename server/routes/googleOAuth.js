import express from 'express';
import { getAuthUrl, handleCallback, getUserGoogleConnection, disconnectGoogle } from '../services/googleOAuthService.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/auth', requireAuth, async (req, res) => {
  try {
    const authUrl = await getAuthUrl(req.user.id);
    res.json({ authUrl });
  } catch (error) {
    console.error('Error generating auth URL:', error);
    res.status(500).json({ error: 'Failed to generate auth URL' });
  }
});

router.get('/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    
    if (!code || !state) {
      return res.redirect('/settings?error=missing_code');
    }
    
    const result = await handleCallback(code, state);
    
    res.redirect('/settings?google_connected=true');
  } catch (error) {
    console.error('Error handling OAuth callback:', error);
    res.redirect('/?error=oauth_failed');
  }
});

router.get('/status', requireAuth, async (req, res) => {
  try {
    const connection = await getUserGoogleConnection(req.user.id);
    
    if (!connection) {
      return res.json({ connected: false });
    }
    
    res.json({
      connected: true,
      email: connection.connected_email,
      gmailEnabled: connection.gmail_enabled,
      calendarEnabled: connection.calendar_enabled
    });
  } catch (error) {
    console.error('Error checking Google connection status:', error);
    res.status(500).json({ error: 'Failed to check connection status' });
  }
});

router.post('/disconnect', requireAuth, async (req, res) => {
  try {
    await disconnectGoogle(req.user.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting Google:', error);
    res.status(500).json({ error: 'Failed to disconnect Google account' });
  }
});

export default router;
