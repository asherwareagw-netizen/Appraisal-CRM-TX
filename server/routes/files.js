import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from '../db.js';
import fs from 'fs';
import { requireAuth, requireOrganization } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);
router.use(requireOrganization);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024
  }
});

router.post('/upload/:appraisal_id', upload.single('file'), async (req, res) => {
  try {
    const { appraisal_id } = req.params;
    const { display_name, description } = req.body;
    
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const appraisalCheck = await pool.query('SELECT id FROM appraisals WHERE id = $1 AND organization_id = $2', [appraisal_id, req.user.organization_id]);
    if (appraisalCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Appraisal not found' });
    }

    const result = await pool.query(`
      INSERT INTO appraisal_files 
      (appraisal_id, file_name, original_name, file_path, file_size, mime_type, uploaded_by, display_name, description)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      appraisal_id,
      req.file.filename,
      req.file.originalname,
      req.file.path,
      req.file.size,
      req.file.mimetype,
      req.user.email,
      display_name?.trim() || null,
      description?.trim() || null
    ]);

    res.json({
      success: true,
      file: result.rows[0]
    });
  } catch (error) {
    console.error('Error uploading file:', error);
    res.status(500).json({ error: 'Failed to upload file' });
  }
});

router.get('/appraisal/:appraisal_id', async (req, res) => {
  try {
    const { appraisal_id } = req.params;
    
    const result = await pool.query(`
      SELECT f.* FROM appraisal_files f
      JOIN appraisals a ON f.appraisal_id = a.id
      WHERE f.appraisal_id = $1 AND a.organization_id = $2
      ORDER BY f.created_at DESC
    `, [appraisal_id, req.user.organization_id]);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching files:', error);
    res.status(500).json({ error: 'Failed to fetch files' });
  }
});

router.get('/download/:file_id', async (req, res) => {
  try {
    const { file_id } = req.params;
    
    const result = await pool.query(`
      SELECT f.* FROM appraisal_files f
      JOIN appraisals a ON f.appraisal_id = a.id
      WHERE f.id = $1 AND a.organization_id = $2
    `, [file_id, req.user.organization_id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'File not found' });
    }

    const fileRecord = result.rows[0];
    const filePath = fileRecord.file_path;

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found on disk' });
    }

    res.download(filePath, fileRecord.original_name);
  } catch (error) {
    console.error('Error downloading file:', error);
    res.status(500).json({ error: 'Failed to download file' });
  }
});

router.put('/:file_id', async (req, res) => {
  try {
    const { file_id } = req.params;
    const { display_name, description } = req.body;

    const check = await pool.query(`
      SELECT f.id FROM appraisal_files f
      JOIN appraisals a ON f.appraisal_id = a.id
      WHERE f.id = $1 AND a.organization_id = $2
    `, [file_id, req.user.organization_id]);

    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'File not found' });
    }

    const result = await pool.query(`
      UPDATE appraisal_files
      SET display_name = $1, description = $2
      WHERE id = $3
      RETURNING *
    `, [display_name?.trim() || null, description?.trim() || null, file_id]);

    res.json({ success: true, file: result.rows[0] });
  } catch (error) {
    console.error('Error updating file:', error);
    res.status(500).json({ error: 'Failed to update file' });
  }
});

router.delete('/:file_id', async (req, res) => {
  try {
    const { file_id } = req.params;
    
    const result = await pool.query(`
      SELECT f.* FROM appraisal_files f
      JOIN appraisals a ON f.appraisal_id = a.id
      WHERE f.id = $1 AND a.organization_id = $2
    `, [file_id, req.user.organization_id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'File not found' });
    }

    const fileRecord = result.rows[0];
    
    if (fs.existsSync(fileRecord.file_path)) {
      fs.unlinkSync(fileRecord.file_path);
    }

    await pool.query(`DELETE FROM appraisal_files WHERE id = $1`, [file_id]);

    res.json({ success: true, message: 'File deleted successfully' });
  } catch (error) {
    console.error('Error deleting file:', error);
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

export default router;
