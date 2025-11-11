import express from 'express';
import crypto from 'crypto';
import { pool } from '../db.js';
import { sendEmail } from '../services/emailService.js';
import { generateDemandLetterPDF } from './documents.js';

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
  const client = await pool.connect();
  
  try {
    const { appraisal_id, to_email, subject, email_type } = req.body;
    
    const fromEmail = process.env.SMTP_FROM_EMAIL || 'onboarding@resend.dev';
    
    let pdfAttachment = null;
    let emailBody = '';
    
    if (email_type === 'demand_letter') {
      const { pdfBuffer, data } = await generateDemandLetterPDF(appraisal_id);
      
      const signatureToken = crypto.randomBytes(32).toString('hex');
      
      await client.query(`
        UPDATE appraisals
        SET signature_token = $1
        WHERE id = $2
      `, [signatureToken, appraisal_id]);
      
      pdfAttachment = {
        filename: `demand_letter_${appraisal_id}.pdf`,
        content: pdfBuffer.toString('base64'),
      };
      
      const baseUrl = process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : 'http://localhost:5000';
      const signatureUrl = `${baseUrl}/sign/${appraisal_id}?token=${signatureToken}`;
      
      emailBody = `
        <html>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <h2 style="color: #2563eb;">Appraisal Demand Letter - Signature Required</h2>
            
            <p>Dear ${data.first_name} ${data.last_name},</p>
            
            <p>Please find attached your appraisal demand letter for the property located at:</p>
            <p style="margin-left: 20px;"><strong>${data.property_address}, ${data.property_city}, ${data.property_state} ${data.property_zip}</strong></p>
            
            <p><strong>Next Steps:</strong></p>
            <ol>
              <li>Review the attached demand letter PDF</li>
              <li>Click the link below to digitally sign the document</li>
              <li>We will submit the signed demand to your insurance carrier</li>
            </ol>
            
            <p style="margin: 30px 0;">
              <a href="${signatureUrl}" 
                 style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">
                Sign Demand Letter Online
              </a>
            </p>
            
            <p><strong>Policy Information:</strong></p>
            <ul style="list-style: none; padding-left: 0;">
              <li>Insurance Company: ${data.insurance_company || 'N/A'}</li>
              <li>Policy Number: ${data.policy_number || 'N/A'}</li>
              <li>Claim Number: ${data.claim_number || 'N/A'}</li>
            </ul>
            
            <p>If you have any questions, please don't hesitate to contact us.</p>
            
            <p>Best regards,<br>Your Appraisal Team</p>
          </body>
        </html>
      `;
      
      await client.query(`
        INSERT INTO documents (appraisal_id, document_type, file_name, file_path, file_size, mime_type)
        VALUES ($1, 'demand_letter', $2, $3, $4, 'application/pdf')
      `, [appraisal_id, `demand_letter_${appraisal_id}.pdf`, `/documents/demand_letter_${appraisal_id}.pdf`, pdfBuffer.length]);
    } else {
      emailBody = req.body.body || 'Email body';
    }
    
    const emailResult = await sendEmail({
      to: to_email,
      subject,
      body: emailBody,
      fromEmail,
      attachments: pdfAttachment ? [pdfAttachment] : []
    });
    
    await client.query('BEGIN');
    
    const insertQuery = emailResult.success 
      ? `INSERT INTO emails (appraisal_id, email_type, from_email, to_email, subject, body, sent_date, status, error_message, message_id)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, $7, $8, $9)
         RETURNING *`
      : `INSERT INTO emails (appraisal_id, email_type, from_email, to_email, subject, body, status, error_message, message_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`;
    
    const insertParams = emailResult.success
      ? [appraisal_id, email_type, fromEmail, to_email, subject, emailBody, 'sent', emailResult.error || null, emailResult.messageId || null]
      : [appraisal_id, email_type, fromEmail, to_email, subject, emailBody, 'failed', emailResult.error || null, emailResult.messageId || null];
    
    const result = await client.query(insertQuery, insertParams);
    
    if (emailResult.success && email_type === 'demand_letter') {
      await client.query(`
        UPDATE appraisals
        SET status = 'demand_sent',
            demand_letter_sent_date = CURRENT_TIMESTAMP
        WHERE id = $1
      `, [appraisal_id]);
    }
    
    await client.query('COMMIT');
    
    if (emailResult.success) {
      res.json({ 
        success: true, 
        email: result.rows[0], 
        message: 'Email sent successfully' 
      });
    } else {
      res.status(500).json({ 
        success: false, 
        error: emailResult.error,
        message: 'Failed to send email',
        email: result.rows[0]
      });
    }
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error sending email:', error);
    res.status(500).json({ error: 'Failed to send email' });
  } finally {
    client.release();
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
