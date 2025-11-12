import express from 'express';
import { pool } from '../db.js';
import { sendEmail } from '../services/emailService.js';
import { generateDemandLetterPDF } from './documents.js';
import { requireAuth, requireOrganization, requireRole, loadAppraisalForUser, getUserAppraisalsQuery } from '../middleware/auth.js';

const router = express.Router();

router.get('/', requireAuth, requireOrganization, async (req, res) => {
  try {
    const { query, params } = await getUserAppraisalsQuery(req.user.id, req.user.organization_id, req.user.role);
    
    const baseQuery = `
      SELECT a.*, c.first_name, c.last_name, c.email as client_email
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
    `;
    
    let finalQuery;
    if (req.user.role === 'owner' || req.user.role === 'admin') {
      finalQuery = `${baseQuery} WHERE a.organization_id = $1 ORDER BY a.created_at DESC`;
    } else {
      finalQuery = `
        ${baseQuery}
        INNER JOIN appraisal_access aa ON a.id = aa.appraisal_id
        WHERE aa.user_id = $1 AND a.organization_id = $2
        ORDER BY a.created_at DESC
      `;
    }
    
    const result = await pool.query(finalQuery, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching appraisals:', error);
    res.status(500).json({ error: 'Failed to fetch appraisals' });
  }
});

router.get('/:id', requireAuth, requireOrganization, loadAppraisalForUser, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT a.*, c.*,
        c.id as client_id,
        c.first_name, c.last_name, c.email as client_email, c.phone as client_phone
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE a.id = $1
    `, [req.appraisal.id]);
    
    res.json({ ...result.rows[0], canEdit: req.canEdit, canManageAccess: req.canManageAccess });
  } catch (error) {
    console.error('Error fetching appraisal:', error);
    res.status(500).json({ error: 'Failed to fetch appraisal' });
  }
});

router.post('/', requireAuth, requireOrganization, requireRole(['owner', 'admin']), async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      client_id,
      property_address,
      property_city,
      property_state,
      property_zip,
      loss_date,
      loss_type,
      notes
    } = req.body;
    
    await client.query('BEGIN');
    
    const result = await client.query(`
      INSERT INTO appraisals (
        client_id, property_address, property_city, property_state, property_zip,
        loss_date, loss_type, notes, status, organization_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft', $9)
      RETURNING *
    `, [client_id, property_address, property_city, property_state || 'TX', property_zip, loss_date, loss_type, notes, req.user.organization_id]);
    
    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating appraisal:', error);
    res.status(500).json({ error: 'Failed to create appraisal' });
  } finally {
    client.release();
  }
});

router.put('/:id', requireAuth, requireOrganization, loadAppraisalForUser, async (req, res) => {
  try {
    if (!req.canEdit) {
      return res.status(403).json({ error: 'You do not have edit permission for this appraisal' });
    }
    
    const { id } = req.params;
    const updates = req.body;
    
    const allowedFields = [
      'client_id', 'property_address', 'property_city', 'property_state', 'property_zip',
      'loss_date', 'loss_type', 'status', 'demand_letter_sent_date', 'demand_letter_signed_date',
      'submitted_to_carrier_date', 'carrier_appraiser_name', 'carrier_appraiser_email',
      'carrier_appraiser_phone', 'carrier_appraiser_selected_date', 'inspection_scheduled_date',
      'inspection_completed_date', 'estimate_amount', 'notes'
    ];
    
    const filteredUpdates = {};
    for (const key of Object.keys(updates)) {
      if (allowedFields.includes(key)) {
        filteredUpdates[key] = updates[key];
      }
    }
    
    if (Object.keys(filteredUpdates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }
    
    const setClause = Object.keys(filteredUpdates)
      .map((key, index) => `${key} = $${index + 2}`)
      .join(', ');
    
    const values = [id, ...Object.values(filteredUpdates)];
    
    const result = await pool.query(`
      UPDATE appraisals
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, values);
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating appraisal:', error);
    res.status(500).json({ error: 'Failed to update appraisal' });
  }
});

router.get('/:id/verify-token', async (req, res) => {
  try {
    const { id } = req.params;
    const { token } = req.query;
    
    if (!token) {
      return res.status(401).json({ error: 'Token is required' });
    }
    
    const result = await pool.query(`
      SELECT a.*, c.first_name, c.last_name, c.email, c.phone, c.address, c.city, c.state, c.zip_code,
             c.insurance_company, c.policy_number, c.claim_number
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE a.id = $1 AND a.signature_token = $2 AND a.demand_letter_signed_date IS NULL
    `, [id, token]);
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired signature token' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error verifying token:', error);
    res.status(500).json({ error: 'Failed to verify token' });
  }
});

router.post('/:id/sign', async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { id } = req.params;
    const { token, signature_name, signature_data } = req.body;
    
    if (!token) {
      return res.status(401).json({ error: 'Token is required' });
    }
    
    await client.query('BEGIN');
    
    const verifyResult = await client.query(`
      SELECT id, signature_token, demand_letter_signed_date
      FROM appraisals
      WHERE id = $1 AND signature_token = $2
    `, [id, token]);
    
    if (verifyResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(401).json({ error: 'Invalid or expired signature token' });
    }
    
    if (verifyResult.rows[0].demand_letter_signed_date) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Document has already been signed' });
    }
    
    const documentCheck = await client.query(`
      SELECT id FROM documents
      WHERE appraisal_id = $1 AND document_type = 'demand_letter'
    `, [id]);
    
    if (documentCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Demand letter document not found' });
    }
    
    await client.query(`
      INSERT INTO signatures (appraisal_id, signer_name, signature_data, ip_address, user_agent)
      VALUES ($1, $2, $3, $4, $5)
    `, [id, signature_name, signature_data, req.ip || req.connection.remoteAddress, req.get('user-agent')]);
    
    await client.query(`
      UPDATE appraisals
      SET demand_letter_signed_date = CURRENT_TIMESTAMP,
          status = 'demand_signed',
          signature_token = NULL,
          signature_data = $2,
          signature_name = $3
      WHERE id = $1
    `, [id, signature_data, signature_name]);
    
    await client.query(`
      UPDATE documents
      SET is_signed = true, signed_date = CURRENT_TIMESTAMP
      WHERE appraisal_id = $1 AND document_type = 'demand_letter'
    `, [id]);
    
    const appraisalData = await client.query(`
      SELECT a.*, c.first_name, c.last_name, c.email
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE a.id = $1
    `, [id]);
    
    const appraisal = appraisalData.rows[0];
    
    await client.query('COMMIT');
    
    const { pdfBuffer } = await generateDemandLetterPDF(id);
    
    const pdfAttachment = {
      filename: `signed_demand_letter_${id}.pdf`,
      content: pdfBuffer.toString('base64'),
    };
    
    const emailBody = `
      <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <h2 style="color: #10b981;">✓ Your Appraisal Demand Letter Has Been Signed</h2>
          
          <p>Dear ${appraisal.first_name} ${appraisal.last_name},</p>
          
          <p>Thank you for signing your appraisal demand letter. Please find the signed document attached to this email for your records.</p>
          
          <p><strong>Property Information:</strong></p>
          <ul style="list-style: none; padding-left: 0;">
            <li>Address: ${appraisal.property_address}, ${appraisal.property_city}, ${appraisal.property_state} ${appraisal.property_zip}</li>
            <li>Loss Type: ${appraisal.loss_type || 'N/A'}</li>
          </ul>
          
          <p><strong>Next Steps:</strong></p>
          <ol>
            <li>We will submit this signed demand letter to your insurance carrier</li>
            <li>You will be copied on the email sent to the carrier</li>
            <li>We'll notify you when the carrier selects their appraiser</li>
          </ol>
          
          <p>If you have any questions, please don't hesitate to contact us.</p>
          
          <p>Best regards,<br>Your Appraisal Team</p>
        </body>
      </html>
    `;
    
    const emailResult = await sendEmail({
      to: appraisal.email,
      subject: 'Your Signed Appraisal Demand Letter',
      body: emailBody,
      attachments: [pdfAttachment]
    });
    
    const emailStatus = emailResult.success ? 'sent' : 'failed';
    await pool.query(`
      INSERT INTO emails (appraisal_id, email_type, from_email, to_email, subject, body, ${emailResult.success ? 'sent_date,' : ''} status, error_message, message_id)
      VALUES ($1, 'signed_demand_copy', $2, $3, $4, $5, ${emailResult.success ? 'CURRENT_TIMESTAMP,' : ''} $6, $7, $8)
    `, [id, 'onboarding@resend.dev', appraisal.email, 'Your Signed Appraisal Demand Letter', emailBody, emailStatus, emailResult.error || null, emailResult.messageId || null]);
    
    if (!emailResult.success) {
      console.error('Failed to send signed copy to insured:', emailResult.error);
      return res.status(500).json({ 
        success: false, 
        error: `Document signed but failed to email copy to insured: ${emailResult.error}`,
        signed: true
      });
    }
    
    res.json({ success: true, message: 'Document signed successfully and copy sent to insured' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error signing document:', error);
    res.status(500).json({ error: 'Failed to sign document' });
  } finally {
    client.release();
  }
});

router.delete('/:id', requireAuth, requireOrganization, requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM appraisals WHERE id = $1 AND organization_id = $2 RETURNING *', [id, req.user.organization_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    res.json({ message: 'Appraisal deleted successfully' });
  } catch (error) {
    console.error('Error deleting appraisal:', error);
    res.status(500).json({ error: 'Failed to delete appraisal' });
  }
});

router.post('/:id/update-status', requireAuth, requireOrganization, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, additionalData } = req.body;
    
    const allowedFields = [
      'status', 'demand_letter_sent_date', 'demand_letter_signed_date',
      'submitted_to_carrier_date', 'carrier_appraiser_name', 'carrier_appraiser_email',
      'carrier_appraiser_phone', 'carrier_appraiser_selected_date', 'inspection_scheduled_date',
      'inspection_completed_date', 'estimate_amount'
    ];
    
    const updateFields = { status };
    if (additionalData) {
      for (const key of Object.keys(additionalData)) {
        if (allowedFields.includes(key)) {
          updateFields[key] = additionalData[key];
        }
      }
    }
    
    const setClause = Object.keys(updateFields)
      .map((key, index) => `${key} = $${index + 3}`)
      .join(', ');
    
    const values = [id, req.user.organization_id, ...Object.values(updateFields)];
    
    const result = await pool.query(`
      UPDATE appraisals
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND organization_id = $2
      RETURNING *
    `, values);
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating status:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

router.get('/:id/access', requireAuth, requireOrganization, requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    
    const appraisal = await pool.query(`
      SELECT id, organization_id FROM appraisals WHERE id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (appraisal.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    const result = await pool.query(`
      SELECT 
        u.id as user_id,
        u.email,
        u.first_name,
        u.last_name,
        ou.role,
        aa.can_edit,
        aa.granted_at,
        granter.first_name || ' ' || granter.last_name as granted_by_name
      FROM appraisal_access aa
      JOIN users u ON aa.user_id = u.id
      JOIN organization_users ou ON u.id = ou.user_id AND ou.organization_id = $1
      LEFT JOIN users granter ON aa.granted_by = granter.id
      WHERE aa.appraisal_id = $2
      ORDER BY ou.role = 'owner' DESC, ou.role = 'admin' DESC, u.first_name ASC
    `, [req.user.organization_id, id]);
    
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching appraisal access:', error);
    res.status(500).json({ error: 'Failed to fetch access list' });
  }
});

router.post('/:id/access', requireAuth, requireOrganization, requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id } = req.params;
    const { user_id, can_edit = false } = req.body;
    
    if (!user_id) {
      return res.status(400).json({ error: 'user_id is required' });
    }
    
    const appraisal = await pool.query(`
      SELECT id, organization_id FROM appraisals WHERE id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (appraisal.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    const user = await pool.query(`
      SELECT ou.role FROM organization_users ou
      WHERE ou.user_id = $1 AND ou.organization_id = $2
    `, [user_id, req.user.organization_id]);
    
    if (user.rows.length === 0) {
      return res.status(400).json({ error: 'User not in organization' });
    }
    
    if (user.rows[0].role === 'owner' || user.rows[0].role === 'admin') {
      return res.status(400).json({ error: 'Cannot grant access to owners or admins - they have full access by default' });
    }
    
    const existingAccess = await pool.query(`
      SELECT id FROM appraisal_access
      WHERE user_id = $1 AND appraisal_id = $2
    `, [user_id, id]);
    
    if (existingAccess.rows.length > 0) {
      return res.status(400).json({ error: 'User already has access to this appraisal' });
    }
    
    const result = await pool.query(`
      INSERT INTO appraisal_access (user_id, appraisal_id, can_edit, granted_by)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [user_id, id, can_edit, req.user.id]);
    
    res.json({ success: true, access: result.rows[0] });
  } catch (error) {
    console.error('Error granting access:', error);
    res.status(500).json({ error: 'Failed to grant access' });
  }
});

router.put('/:id/access/:userId', requireAuth, requireOrganization, requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id, userId } = req.params;
    const { can_edit } = req.body;
    
    if (can_edit === undefined) {
      return res.status(400).json({ error: 'can_edit is required' });
    }
    
    const appraisal = await pool.query(`
      SELECT id, organization_id FROM appraisals WHERE id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (appraisal.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    const user = await pool.query(`
      SELECT ou.role FROM organization_users ou
      WHERE ou.user_id = $1 AND ou.organization_id = $2
    `, [userId, req.user.organization_id]);
    
    if (user.rows.length > 0 && (user.rows[0].role === 'owner' || user.rows[0].role === 'admin')) {
      return res.status(400).json({ error: 'Cannot modify access for owners or admins - they have full access by default' });
    }
    
    const result = await pool.query(`
      UPDATE appraisal_access
      SET can_edit = $1, granted_by = $2, granted_at = CURRENT_TIMESTAMP
      WHERE user_id = $3 AND appraisal_id = $4
      RETURNING *
    `, [can_edit, req.user.id, userId, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Access record not found' });
    }
    
    res.json({ success: true, access: result.rows[0] });
  } catch (error) {
    console.error('Error updating access:', error);
    res.status(500).json({ error: 'Failed to update access' });
  }
});

router.delete('/:id/access/:userId', requireAuth, requireOrganization, requireRole(['owner', 'admin']), async (req, res) => {
  try {
    const { id, userId } = req.params;
    
    const appraisal = await pool.query(`
      SELECT id, organization_id FROM appraisals WHERE id = $1 AND organization_id = $2
    `, [id, req.user.organization_id]);
    
    if (appraisal.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    const result = await pool.query(`
      DELETE FROM appraisal_access
      WHERE user_id = $1 AND appraisal_id = $2
      RETURNING *
    `, [userId, id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Access record not found' });
    }
    
    res.json({ success: true, message: 'Access revoked' });
  } catch (error) {
    console.error('Error revoking access:', error);
    res.status(500).json({ error: 'Failed to revoke access' });
  }
});

export default router;
