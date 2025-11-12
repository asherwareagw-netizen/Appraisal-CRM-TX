import express from 'express';
import { pool } from '../db.js';
import { scanGmailInbox } from '../services/gmailService.js';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

router.post('/scan-inbox', async (req, res) => {
  try {
    const scanResult = await scanGmailInbox({ userId: req.user.id, maxResults: 50 });
    
    if (!scanResult.success) {
      return res.status(500).json({ error: scanResult.error });
    }
    
    const gmailMessages = scanResult.messages;
    const newNotifications = [];
    
    for (const message of gmailMessages) {
      const existingCheck = await pool.query(
        'SELECT id FROM incoming_email_notifications WHERE gmail_message_id = $1',
        [message.id]
      );
      
      if (existingCheck.rows.length > 0) {
        continue;
      }
      
      const subject = message.subject || '';
      const body = message.body || '';
      const fromEmail = message.from || '';
      
      const searchText = `${subject} ${body}`.toLowerCase();
      
      let matchedAppraisal = null;
      let matchedClaimNumber = null;
      let matchedInsuredName = null;
      
      const appraisalsResult = await pool.query(`
        SELECT a.id, c.claim_number, c.first_name, c.last_name, c.email
        FROM appraisals a
        LEFT JOIN clients c ON a.client_id = c.id
        WHERE (c.claim_number IS NOT NULL OR c.email IS NOT NULL) AND a.organization_id = $1
      `, [req.user.organization_id]);
      
      for (const appraisal of appraisalsResult.rows) {
        if (appraisal.claim_number && searchText.includes(appraisal.claim_number.toLowerCase())) {
          matchedAppraisal = appraisal.id;
          matchedClaimNumber = appraisal.claim_number;
          break;
        }
        
        const insuredName = `${appraisal.first_name} ${appraisal.last_name}`.toLowerCase();
        if (insuredName && searchText.includes(insuredName)) {
          matchedAppraisal = appraisal.id;
          matchedInsuredName = `${appraisal.first_name} ${appraisal.last_name}`;
          break;
        }
        
        if (appraisal.email && (fromEmail.toLowerCase().includes(appraisal.email.toLowerCase()) || 
            searchText.includes(appraisal.email.toLowerCase()))) {
          matchedAppraisal = appraisal.id;
          matchedInsuredName = `${appraisal.first_name} ${appraisal.last_name}`;
          break;
        }
      }
      
      if (matchedAppraisal) {
        const result = await pool.query(`
          INSERT INTO incoming_email_notifications 
          (gmail_message_id, from_email, subject, body, received_date, matched_appraisal_id, matched_claim_number, matched_insured_name, status)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
          RETURNING *
        `, [
          message.id,
          fromEmail,
          subject,
          body,
          message.receivedDate || new Date(),
          matchedAppraisal,
          matchedClaimNumber,
          matchedInsuredName
        ]);
        
        newNotifications.push(result.rows[0]);
      }
    }
    
    res.json({ 
      success: true, 
      scanned: gmailMessages.length,
      matched: newNotifications.length,
      notifications: newNotifications 
    });
  } catch (error) {
    console.error('Error scanning inbox:', error);
    res.status(500).json({ error: 'Failed to scan inbox' });
  }
});

router.get('/notifications', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT n.*, 
             a.property_address,
             c.first_name,
             c.last_name
      FROM incoming_email_notifications n
      LEFT JOIN appraisals a ON n.matched_appraisal_id = a.id
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE n.status = 'pending' AND a.organization_id = $1
      ORDER BY n.received_date DESC
      LIMIT 50
    `, [req.user.organization_id]);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

router.post('/notifications/:id/add-to-file', async (req, res) => {
  try {
    const { id } = req.params;
    
    const notification = await pool.query(
      'SELECT * FROM incoming_email_notifications WHERE id = $1',
      [id]
    );
    
    if (notification.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    
    const notif = notification.rows[0];
    
    await pool.query(`
      INSERT INTO emails (appraisal_id, email_type, from_email, subject, body, received_date, status)
      VALUES ($1, 'carrier_response', $2, $3, $4, $5, 'received')
    `, [
      notif.matched_appraisal_id,
      notif.from_email,
      notif.subject,
      notif.body,
      notif.received_date
    ]);
    
    await pool.query(`
      UPDATE incoming_email_notifications 
      SET status = 'added', added_to_file = true
      WHERE id = $1
    `, [id]);
    
    res.json({ success: true, message: 'Email added to appraisal file' });
  } catch (error) {
    console.error('Error adding to file:', error);
    res.status(500).json({ error: 'Failed to add email to file' });
  }
});

router.post('/notifications/:id/dismiss', async (req, res) => {
  try {
    const { id } = req.params;
    
    await pool.query(`
      UPDATE incoming_email_notifications 
      SET status = 'dismissed'
      WHERE id = $1
    `, [id]);
    
    res.json({ success: true, message: 'Notification dismissed' });
  } catch (error) {
    console.error('Error dismissing notification:', error);
    res.status(500).json({ error: 'Failed to dismiss notification' });
  }
});

export default router;
