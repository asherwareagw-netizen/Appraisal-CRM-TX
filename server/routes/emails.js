import express from 'express';
import { pool } from '../db.js';
import nodemailer from 'nodemailer';

const router = express.Router();

router.get('/appraisal/:appraisalId', async (req, res) => {
  try {
    const { appraisalId } = req.params;
    const result = await pool.query(
      'SELECT * FROM emails WHERE appraisal_id = $1 ORDER BY created_at DESC',
      [appraisalId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching emails:', error);
    res.status(500).json({ error: 'Failed to fetch emails' });
  }
});

router.post('/send', async (req, res) => {
  try {
    const { appraisal_id, to_email, subject, body, email_type } = req.body;
    
    const result = await pool.query(`
      INSERT INTO emails (appraisal_id, email_type, from_email, to_email, subject, body, sent_date)
      VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
      RETURNING *
    `, [appraisal_id, email_type, process.env.SMTP_FROM_EMAIL || 'noreply@appraisal-crm.com', to_email, subject, body]);
    
    res.json({ success: true, email: result.rows[0], message: 'Email queued for sending' });
  } catch (error) {
    console.error('Error sending email:', error);
    res.status(500).json({ error: 'Failed to send email' });
  }
});

router.post('/parse-carrier-response', async (req, res) => {
  try {
    const { appraisal_id, email_body, from_email, subject } = req.body;
    
    const carrierAppraiserPattern = /appraiser[:\s]+([A-Za-z\s]+)/i;
    const emailPattern = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/;
    const phonePattern = /(\d{3}[-.\s]?\d{3}[-.\s]?\d{4})/;
    
    const appraiserMatch = email_body.match(carrierAppraiserPattern);
    const emailMatch = email_body.match(emailPattern);
    const phoneMatch = email_body.match(phonePattern);
    
    const parsedData = {
      carrier_appraiser_name: appraiserMatch ? appraiserMatch[1].trim() : null,
      carrier_appraiser_email: emailMatch ? emailMatch[0] : null,
      carrier_appraiser_phone: phoneMatch ? phoneMatch[0] : null
    };
    
    const emailResult = await pool.query(`
      INSERT INTO emails (
        appraisal_id, email_type, from_email, subject, body, 
        received_date, is_carrier_response, carrier_appraiser_detected, parsed_data
      )
      VALUES ($1, 'carrier_response', $2, $3, $4, CURRENT_TIMESTAMP, true, $5, $6)
      RETURNING *
    `, [appraisal_id, from_email, subject, email_body, !!appraiserMatch, JSON.stringify(parsedData)]);
    
    if (parsedData.carrier_appraiser_name) {
      await pool.query(`
        UPDATE appraisals
        SET carrier_appraiser_name = $1,
            carrier_appraiser_email = $2,
            carrier_appraiser_phone = $3,
            carrier_appraiser_selected_date = CURRENT_TIMESTAMP,
            status = 'carrier_appraiser_selected'
        WHERE id = $4
      `, [parsedData.carrier_appraiser_name, parsedData.carrier_appraiser_email, parsedData.carrier_appraiser_phone, appraisal_id]);
      
      await pool.query(`
        INSERT INTO notifications (appraisal_id, notification_type, title, message)
        VALUES ($1, 'carrier_appraiser_selected', 'Carrier Appraiser Selected', $2)
      `, [appraisal_id, `Carrier has selected ${parsedData.carrier_appraiser_name} as their appraiser.`]);
    }
    
    res.json({ success: true, parsed_data: parsedData, email: emailResult.rows[0] });
  } catch (error) {
    console.error('Error parsing carrier response:', error);
    res.status(500).json({ error: 'Failed to parse carrier response' });
  }
});

export default router;
