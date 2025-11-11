import express from 'express';
import { pool } from '../db.js';
import PDFDocument from 'pdfkit';
import { format } from 'date-fns';

const router = express.Router();

export async function generateDemandLetterPDF(appraisal_id) {
  return new Promise(async (resolve, reject) => {
    try {
      const appraisalResult = await pool.query(`
        SELECT a.*, c.first_name, c.last_name, c.email, c.phone, c.address, c.city, c.state, c.zip_code,
               c.insurance_company, c.policy_number, c.claim_number
        FROM appraisals a
        LEFT JOIN clients c ON a.client_id = c.id
        WHERE a.id = $1
      `, [appraisal_id]);
      
      if (appraisalResult.rows.length === 0) {
        return reject(new Error('Appraisal not found'));
      }
      
      const data = appraisalResult.rows[0];
      const doc = new PDFDocument({ margin: 50 });
      const chunks = [];
      
      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(chunks);
        resolve({ pdfBuffer, data });
      });
      doc.on('error', reject);
      
      doc.fontSize(20).text('APPRAISAL DEMAND LETTER', { align: 'center' });
      doc.moveDown();
      
      doc.fontSize(12);
      doc.text(`Date: ${format(new Date(), 'MMMM dd, yyyy')}`);
      doc.moveDown();
      
      doc.text('To:', { continued: false });
      doc.text(data.insurance_company || 'Insurance Company');
      doc.moveDown();
      
      doc.text('Re: Appraisal Demand', { underline: true });
      doc.moveDown();
      
      doc.text(`Policy Number: ${data.policy_number || 'N/A'}`);
      doc.text(`Claim Number: ${data.claim_number || 'N/A'}`);
      doc.text(`Insured: ${data.first_name} ${data.last_name}`);
      doc.text(`Property Address: ${data.property_address}, ${data.property_city}, ${data.property_state} ${data.property_zip}`);
      doc.text(`Date of Loss: ${data.loss_date ? format(new Date(data.loss_date), 'MMMM dd, yyyy') : 'N/A'}`);
      doc.text(`Loss Type: ${data.loss_type || 'N/A'}`);
      doc.moveDown();
      
      doc.text('Dear Claims Representative,', { continued: false });
      doc.moveDown();
      
      const demandText = `This letter serves as a formal demand for appraisal pursuant to the appraisal provision contained in the above-referenced insurance policy. Due to a disagreement regarding the amount of loss, we are invoking our right to appraisal under the policy terms.

As required by the policy, each party shall select a competent and impartial appraiser. The two appraisers shall then select an umpire. If the appraisers cannot agree on an umpire within 15 days, either party may request that a judge select an umpire.

Please confirm receipt of this demand and provide the name and contact information of your appointed appraiser within 20 days of the date of this letter.

We look forward to resolving this matter through the appraisal process.`;
      
      doc.text(demandText, { align: 'justify' });
      doc.moveDown(2);
      
      doc.text('Sincerely,');
      doc.moveDown(3);
      doc.text('_________________________________');
      doc.text(`${data.first_name} ${data.last_name}`);
      doc.text('Insured');
      
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

router.get('/appraisal/:appraisalId', async (req, res) => {
  try {
    const { appraisalId } = req.params;
    const result = await pool.query(
      'SELECT * FROM documents WHERE appraisal_id = $1 ORDER BY created_at DESC',
      [appraisalId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching documents:', error);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

router.post('/generate-demand-letter', async (req, res) => {
  try {
    const { appraisal_id } = req.body;
    
    const appraisalResult = await pool.query(`
      SELECT a.*, c.first_name, c.last_name, c.email, c.phone, c.address, c.city, c.state, c.zip_code,
             c.insurance_company, c.policy_number, c.claim_number
      FROM appraisals a
      LEFT JOIN clients c ON a.client_id = c.id
      WHERE a.id = $1
    `, [appraisal_id]);
    
    if (appraisalResult.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }
    
    const data = appraisalResult.rows[0];
    
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', async () => {
      const pdfBuffer = Buffer.concat(chunks);
      const fileName = `demand_letter_${appraisal_id}_${Date.now()}.pdf`;
      
      await pool.query(`
        INSERT INTO documents (appraisal_id, document_type, file_name, file_path, file_size, mime_type)
        VALUES ($1, 'demand_letter', $2, $3, $4, 'application/pdf')
      `, [appraisal_id, fileName, `/documents/${fileName}`, pdfBuffer.length]);
      
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.send(pdfBuffer);
    });
    
    doc.fontSize(20).text('APPRAISAL DEMAND LETTER', { align: 'center' });
    doc.moveDown();
    
    doc.fontSize(12);
    doc.text(`Date: ${format(new Date(), 'MMMM dd, yyyy')}`);
    doc.moveDown();
    
    doc.text('To:', { continued: false });
    doc.text(data.insurance_company || 'Insurance Company');
    doc.moveDown();
    
    doc.text('Re: Appraisal Demand', { underline: true });
    doc.moveDown();
    
    doc.text(`Policy Number: ${data.policy_number || 'N/A'}`);
    doc.text(`Claim Number: ${data.claim_number || 'N/A'}`);
    doc.text(`Insured: ${data.first_name} ${data.last_name}`);
    doc.text(`Property Address: ${data.property_address}, ${data.property_city}, ${data.property_state} ${data.property_zip}`);
    doc.text(`Date of Loss: ${data.loss_date ? format(new Date(data.loss_date), 'MMMM dd, yyyy') : 'N/A'}`);
    doc.text(`Loss Type: ${data.loss_type || 'N/A'}`);
    doc.moveDown();
    
    doc.text('Dear Claims Representative,', { continued: false });
    doc.moveDown();
    
    const demandText = `This letter serves as a formal demand for appraisal pursuant to the appraisal provision contained in the above-referenced insurance policy. Due to a disagreement regarding the amount of loss, we are invoking our right to appraisal under the policy terms.

As required by the policy, each party shall select a competent and impartial appraiser. The two appraisers shall then select an umpire. If the appraisers cannot agree on an umpire within 15 days, either party may request that a judge select an umpire.

Please confirm receipt of this demand and provide the name and contact information of your appointed appraiser within 20 days of the date of this letter.

We look forward to resolving this matter through the appraisal process.`;
    
    doc.text(demandText, { align: 'justify' });
    doc.moveDown(2);
    
    doc.text('Sincerely,');
    doc.moveDown(3);
    doc.text('_________________________________');
    doc.text(`${data.first_name} ${data.last_name}`);
    doc.text('Insured');
    
    doc.end();
  } catch (error) {
    console.error('Error generating demand letter:', error);
    res.status(500).json({ error: 'Failed to generate demand letter' });
  }
});

router.post('/:id/mark-signed', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(`
      UPDATE documents
      SET is_signed = true, signed_date = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `, [id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }
    
    const doc = result.rows[0];
    await pool.query(`
      UPDATE appraisals
      SET demand_letter_signed_date = CURRENT_TIMESTAMP, status = 'demand_signed'
      WHERE id = $1
    `, [doc.appraisal_id]);
    
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error marking document as signed:', error);
    res.status(500).json({ error: 'Failed to mark document as signed' });
  }
});

export default router;
