import { pool } from '../db.js';
import { generateRoofScopeItems } from '../config/roofEstimateMapping.js';

/**
 * Auto-generates scope items from inspection questionnaire answers
 * 
 * @param {number} inspectionId - The inspection ID
 * @param {object} inspectionData - The inspection questionnaire data
 * @param {object} client - Database client (for transaction support)
 * @returns {Promise<Array>} Array of generated scope items
 */
export async function generateAutoScopeItems(inspectionId, inspectionData, client = null) {
  const dbClient = client || pool;
  const allScopeItems = [];
  
  try {
    // Generate roof scope items
    const roofItems = generateRoofScopeItems(inspectionData);
    allScopeItems.push(...roofItems);
    
    // TODO: Add other sections (elevations, protrusions, etc.)
    
    if (allScopeItems.length === 0) {
      return allScopeItems;
    }
    
    // For each auto-generated item, look up the price list item ID
    const enrichedItems = [];
    for (const item of allScopeItems) {
      const result = await dbClient.query(
        `SELECT id, unit_cost FROM xactimate_price_list 
         WHERE cat = $1 AND sel = $2 
         LIMIT 1`,
        [item.cat, item.sel]
      );
      
      if (result.rows.length > 0) {
        const priceListItem = result.rows[0];
        enrichedItems.push({
          price_list_item_id: priceListItem.id,
          cat: item.cat,
          sel: item.sel,
          description: item.description,
          unit: item.unit,
          unit_cost: parseFloat(priceListItem.unit_cost),
          quantity: item.quantity,
          notes: item.notes || '',
          source: 'auto'
        });
      }
    }
    
    return enrichedItems;
  } catch (error) {
    console.error('Error generating auto scope items:', error);
    throw error;
  }
}

/**
 * Upsert auto-generated scope items for an inspection
 * Deletes existing auto-generated items and inserts new ones
 * 
 * @param {number} inspectionId - The inspection ID
 * @param {Array} autoScopeItems - Array of scope items to insert
 * @param {object} client - Database client (for transaction support)
 */
export async function upsertAutoScopeItems(inspectionId, autoScopeItems, client) {
  if (autoScopeItems.length === 0) {
    return;
  }
  
  // Delete existing auto-generated scope items
  await client.query(
    `DELETE FROM scope_items 
     WHERE inspection_id = $1 AND notes LIKE '%Auto-generated%'`,
    [inspectionId]
  );
  
  // Insert new auto-generated items
  for (const item of autoScopeItems) {
    await client.query(
      `INSERT INTO scope_items 
       (inspection_id, price_list_item_id, quantity, notes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, NOW(), NOW())`,
      [inspectionId, item.price_list_item_id, item.quantity, item.notes]
    );
  }
}
