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

router.post('/connect-gmail', async (req, res) => {
  try {
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const xReplitToken = process.env.REPL_IDENTITY 
      ? 'repl ' + process.env.REPL_IDENTITY 
      : process.env.WEB_REPL_RENEWAL 
      ? 'depl ' + process.env.WEB_REPL_RENEWAL 
      : null;

    if (!xReplitToken || !hostname) {
      return res.status(500).json({ error: 'Replit environment not configured' });
    }

    const createResponse = await fetch(
      'https://' + hostname + '/api/v2/connection',
      {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X_REPLIT_TOKEN': xReplitToken
        },
        body: JSON.stringify({
          connector_name: 'google-mail'
        })
      }
    );

    const connectionData = await createResponse.json();
    
    console.log('Gmail connection response:', JSON.stringify(connectionData, null, 2));
    
    if (connectionData.setup_url) {
      res.json({ setupUrl: connectionData.setup_url });
    } else if (connectionData.id) {
      const checkResponse = await fetch(
        'https://' + hostname + '/api/v2/connection/' + connectionData.id,
        {
          headers: {
            'Accept': 'application/json',
            'X_REPLIT_TOKEN': xReplitToken
          }
        }
      );
      const connectionDetails = await checkResponse.json();
      console.log('Gmail connection details:', JSON.stringify(connectionDetails, null, 2));
      
      if (connectionDetails.setup_url) {
        res.json({ setupUrl: connectionDetails.setup_url });
      } else {
        res.json({ message: 'Gmail connection created. Setup URL: ' + (connectionDetails.setup_url || 'not available'), data: connectionData });
      }
    } else {
      res.json({ message: 'Gmail connection initiated. Please check for a setup prompt.', data: connectionData });
    }
  } catch (error) {
    console.error('Error initiating Gmail connection:', error);
    res.status(500).json({ error: 'Failed to initiate Gmail connection' });
  }
});

router.post('/connect-calendar', async (req, res) => {
  try {
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const xReplitToken = process.env.REPL_IDENTITY 
      ? 'repl ' + process.env.REPL_IDENTITY 
      : process.env.WEB_REPL_RENEWAL 
      ? 'depl ' + process.env.WEB_REPL_RENEWAL 
      : null;

    if (!xReplitToken || !hostname) {
      return res.status(500).json({ error: 'Replit environment not configured' });
    }

    const createResponse = await fetch(
      'https://' + hostname + '/api/v2/connection',
      {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X_REPLIT_TOKEN': xReplitToken
        },
        body: JSON.stringify({
          connector_name: 'google-calendar'
        })
      }
    );

    const connectionData = await createResponse.json();
    
    console.log('Calendar connection response:', JSON.stringify(connectionData, null, 2));
    
    if (connectionData.setup_url) {
      res.json({ setupUrl: connectionData.setup_url });
    } else if (connectionData.id) {
      const checkResponse = await fetch(
        'https://' + hostname + '/api/v2/connection/' + connectionData.id,
        {
          headers: {
            'Accept': 'application/json',
            'X_REPLIT_TOKEN': xReplitToken
          }
        }
      );
      const connectionDetails = await checkResponse.json();
      console.log('Calendar connection details:', JSON.stringify(connectionDetails, null, 2));
      
      if (connectionDetails.setup_url) {
        res.json({ setupUrl: connectionDetails.setup_url });
      } else {
        res.json({ message: 'Calendar connection created. Setup URL: ' + (connectionDetails.setup_url || 'not available'), data: connectionData });
      }
    } else {
      res.json({ message: 'Google Calendar connection initiated. Please check for a setup prompt.', data: connectionData });
    }
  } catch (error) {
    console.error('Error initiating Calendar connection:', error);
    res.status(500).json({ error: 'Failed to initiate Calendar connection' });
  }
});

export default router;
