import express from 'express';
import { pool } from '../db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM user_settings WHERE id = 1');
    
    if (result.rows.length === 0) {
      await pool.query(`
        INSERT INTO user_settings (id, full_name, email, company_name)
        VALUES (1, 'User', '', 'My Appraisal Company')
      `);
      const newResult = await pool.query('SELECT * FROM user_settings WHERE id = 1');
      return res.json(newResult.rows[0]);
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching user settings:', error);
    res.status(500).json({ error: 'Failed to fetch user settings' });
  }
});

router.put('/', async (req, res) => {
  try {
    const { full_name, email, company_name, phone, address, city, state, zip_code } = req.body;
    
    const result = await pool.query(`
      UPDATE user_settings
      SET full_name = $1, email = $2, company_name = $3, phone = $4, 
          address = $5, city = $6, state = $7, zip_code = $8, updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
      RETURNING *
    `, [full_name, email, company_name, phone, address, city, state, zip_code]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User settings not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating user settings:', error);
    res.status(500).json({ error: 'Failed to update user settings' });
  }
});

router.get('/integration-status', async (req, res) => {
  try {
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const xReplitToken = process.env.REPL_IDENTITY 
      ? 'repl ' + process.env.REPL_IDENTITY 
      : process.env.WEB_REPL_RENEWAL 
      ? 'depl ' + process.env.WEB_REPL_RENEWAL 
      : null;

    if (!xReplitToken || !hostname) {
      return res.json({ gmail: false, googleCalendar: false });
    }

    const gmailConnection = await fetch(
      'https://' + hostname + '/api/v2/connection?connector_names=google-mail',
      {
        headers: {
          'Accept': 'application/json',
          'X_REPLIT_TOKEN': xReplitToken
        }
      }
    ).then(r => r.json()).catch(() => ({ items: [] }));

    const calendarConnection = await fetch(
      'https://' + hostname + '/api/v2/connection?connector_names=google-calendar',
      {
        headers: {
          'Accept': 'application/json',
          'X_REPLIT_TOKEN': xReplitToken
        }
      }
    ).then(r => r.json()).catch(() => ({ items: [] }));

    const gmailConnected = gmailConnection.items && gmailConnection.items.length > 0;
    const calendarConnected = calendarConnection.items && calendarConnection.items.length > 0;

    await pool.query(`
      UPDATE user_settings 
      SET gmail_connected = $1, google_calendar_connected = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `, [gmailConnected, calendarConnected]);

    res.json({
      gmail: gmailConnected,
      googleCalendar: calendarConnected
    });
  } catch (error) {
    console.error('Error checking integration status:', error);
    res.json({ gmail: false, googleCalendar: false });
  }
});

export default router;
