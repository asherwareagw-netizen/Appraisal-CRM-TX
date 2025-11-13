import { pool } from '../db.js';

export async function generateEstimateFromInspection(inspectionId, userId, clientConnection = null) {
  const client = clientConnection || await pool.connect();
  const shouldManageTransaction = !clientConnection;
  
  try {
    if (shouldManageTransaction) {
      await client.query('BEGIN');
    }

    // Get inspection details
    const inspectionResult = await client.query(
      'SELECT * FROM inspections WHERE id = $1',
      [inspectionId]
    );

    if (inspectionResult.rows.length === 0) {
      throw new Error('Inspection not found');
    }

    const inspection = inspectionResult.rows[0];

    // Get scope items for this inspection
    const scopeItemsResult = await client.query(
      `SELECT 
         si.*,
         pl.cat,
         pl.sel,
         pl.description,
         pl.unit,
         pl.unit_cost,
         pl.activity,
         pl.group_code,
         pl.group_description
       FROM scope_items si
       LEFT JOIN xactimate_price_list pl ON si.price_list_item_id = pl.id
       WHERE si.inspection_id = $1
       ORDER BY si.created_at`,
      [inspectionId]
    );

    const scopeItems = scopeItemsResult.rows;

    if (scopeItems.length === 0) {
      if (shouldManageTransaction) {
        await client.query('ROLLBACK');
      }
      return null; // No scope items, no estimate to generate
    }

    // Build line items array from scope items
    const lineItems = scopeItems.map(item => ({
      description: `${item.cat} - ${item.sel}: ${item.description}`,
      quantity: parseFloat(item.quantity),
      unit: item.unit,
      unit_price: parseFloat(item.unit_cost),
      total: parseFloat(item.unit_cost) * parseFloat(item.quantity),
      category: item.group_code || item.cat,
      notes: item.notes || ''
    }));

    // Calculate totals
    const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
    const tax = 0; // No tax calculation for now
    const total = subtotal + tax;

    // Create estimate record with JSONB line_items (use ON CONFLICT to handle concurrent requests)
    const estimateResult = await client.query(
      `INSERT INTO estimates 
       (appraisal_id, inspection_id, line_items, subtotal, tax, total, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       ON CONFLICT (inspection_id) DO NOTHING
       RETURNING *`,
      [
        inspection.appraisal_id,
        inspectionId,
        JSON.stringify(lineItems),
        subtotal,
        tax,
        total,
        'draft'
      ]
    );

    // If no rows returned, estimate already exists (concurrent request won the race)
    if (estimateResult.rows.length === 0) {
      const existingResult = await client.query(
        'SELECT * FROM estimates WHERE inspection_id = $1',
        [inspectionId]
      );
      return existingResult.rows[0];
    }

    const estimate = estimateResult.rows[0];

    if (shouldManageTransaction) {
      await client.query('COMMIT');
    }
    return estimate;
  } catch (error) {
    if (shouldManageTransaction) {
      await client.query('ROLLBACK');
    }
    throw error;
  } finally {
    if (shouldManageTransaction) {
      client.release();
    }
  }
}
