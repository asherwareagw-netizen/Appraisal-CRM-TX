import { pool } from '../db.js';

/**
 * Generate scope items from inspection_damages table
 * Maps damaged components to Xactimate price list items using component_scope_rules
 * 
 * @param {number} inspectionId - The inspection ID
 * @param {object} client - Database client (for transaction support)
 * @returns {Promise<Array>} Array of generated scope items
 */
export async function generateScopeFromDamages(inspectionId, client = null) {
  const dbClient = client || pool;
  
  try {
    // Get all damages for this inspection
    const damagesResult = await dbClient.query(
      `SELECT 
         id.id as damage_id,
         id.inspection_id,
         id.component_id,
         id.category,
         id.component_name,
         id.quantity,
         id.quantity_unit,
         id.attributes,
         id.notes as damage_notes,
         id.severity,
         dc.name as dc_name,
         dc.description as dc_description,
         dc.quantity_label,
         dc.required_fields,
         dc.default_attributes
       FROM inspection_damages id
       JOIN damage_components dc ON id.component_id = dc.id
       WHERE id.inspection_id = $1
       ORDER BY dc.category, dc.sort_order`,
      [inspectionId]
    );
    
    const damages = damagesResult.rows;
    
    if (damages.length === 0) {
      return [];
    }
    
    const scopeItems = [];
    
    // Process each damage
    for (const damage of damages) {
      // Get scope rules for this component
      const rulesResult = await dbClient.query(
        `SELECT csr.*, pl.cat, pl.sel, pl.description, pl.unit, pl.unit_cost
         FROM component_scope_rules csr
         JOIN xactimate_price_list pl ON csr.price_list_id = pl.id
         WHERE csr.component_id = $1
         ORDER BY csr.sort_order`,
        [damage.component_id]
      );
      
      const rules = rulesResult.rows;
      
      if (rules.length === 0) {
        // No rules defined, use manual mapping for roof shingles
        if (damage.component_name === 'Roof Surface - Composition Shingles') {
          const item = await mapRoofShingles(damage, dbClient);
          if (item) scopeItems.push(item);
        }
        // Add other manual mappings as needed
        continue;
      }
      
      // Apply each rule
      for (const rule of rules) {
        // Check if attribute conditions match
        const attributes = typeof damage.attributes === 'string' 
          ? JSON.parse(damage.attributes) 
          : (damage.attributes || {});
        
        const conditionsMet = checkAttributeConditions(attributes, rule.attribute_conditions);
        
        if (conditionsMet) {
          const quantity = parseFloat(damage.quantity) * parseFloat(rule.quantity_multiplier || 1.0);
          
          scopeItems.push({
            inspection_id: inspectionId,
            price_list_id: rule.price_list_id,
            cat: rule.cat,
            sel: rule.sel,
            description: rule.description,
            unit: rule.unit,
            quantity: quantity,
            notes: formatNotes(rule.notes_template, damage, attributes)
          });
        }
      }
    }
    
    return scopeItems;
  } catch (error) {
    console.error('Error generating scope from damages:', error);
    throw error;
  }
}

/**
 * Check if attributes match the rule conditions
 */
function checkAttributeConditions(attributes, conditionsJson) {
  if (!conditionsJson) return true; // No conditions means always match
  
  const conditions = typeof conditionsJson === 'string' 
    ? JSON.parse(conditionsJson) 
    : conditionsJson;
  
  if (!conditions || Object.keys(conditions).length === 0) return true;
  
  // Check each condition
  for (const [key, value] of Object.entries(conditions)) {
    if (attributes[key] !== value) {
      return false;
    }
  }
  
  return true;
}

/**
 * Format notes template with damage data
 */
function formatNotes(template, damage, attributes) {
  if (!template) {
    return `Auto-generated from ${damage.component_name} - ${damage.notes || ''}`.trim();
  }
  
  let notes = template;
  notes = notes.replace('{quantity}', damage.quantity);
  notes = notes.replace('{unit}', damage.quantity_unit);
  notes = notes.replace('{notes}', damage.notes || '');
  
  // Replace attribute placeholders
  for (const [key, value] of Object.entries(attributes)) {
    notes = notes.replace(`{${key}}`, value);
  }
  
  return notes;
}

/**
 * Manual mapping for roof shingles (temporary until rules are seeded)
 */
async function mapRoofShingles(damage, dbClient) {
  const attributes = typeof damage.attributes === 'string' 
    ? JSON.parse(damage.attributes) 
    : (damage.attributes || {});
  
  const shingleGrade = attributes.shingleGrade || 'laminated';
  const includeUnderlayment = attributes.includeUnderlayment !== false;
  
  // Map to Xactimate codes
  const gradeMap = {
    '3-tab': includeUnderlayment ? 'RFG_240' : 'RFG_240S',
    'laminated': includeUnderlayment ? 'RFG_300' : 'RFG_300S',
    'high-grade': includeUnderlayment ? 'RFG_400' : 'RFG_400S',
    'impact-resistant': includeUnderlayment ? 'RFG_400I' : 'RFG_400IS'
  };
  
  const selCode = gradeMap[shingleGrade];
  if (!selCode) return null;
  
  const [cat, sel] = selCode.split('_');
  
  // Look up price list item
  const result = await dbClient.query(
    `SELECT id, cat, sel, description, unit, unit_cost 
     FROM xactimate_price_list 
     WHERE cat = $1 AND sel = $2 
     LIMIT 1`,
    [cat, sel]
  );
  
  if (result.rows.length === 0) return null;
  
  const priceItem = result.rows[0];
  
  return {
    inspection_id: damage.inspection_id,
    price_list_id: priceItem.id,
    cat: priceItem.cat,
    sel: priceItem.sel,
    description: priceItem.description,
    unit: priceItem.unit,
    quantity: parseFloat(damage.quantity),
    notes: `Auto-generated from ${damage.component_name}: ${shingleGrade} shingles, ${includeUnderlayment ? 'with' : 'without'} underlayment`
  };
}

/**
 * Upsert scope items - delete old auto-generated ones and insert new
 */
export async function upsertScopeItems(inspectionId, scopeItems, client) {
  if (scopeItems.length === 0) {
    return;
  }
  
  // Delete existing scope items for this inspection
  await client.query(
    'DELETE FROM scope_items WHERE inspection_id = $1',
    [inspectionId]
  );
  
  // Insert new scope items
  for (const item of scopeItems) {
    await client.query(
      `INSERT INTO scope_items 
       (inspection_id, price_list_id, cat, sel, description, unit, quantity, notes, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
      [
        item.inspection_id,
        item.price_list_id,
        item.cat,
        item.sel,
        item.description,
        item.unit,
        item.quantity,
        item.notes
      ]
    );
  }
}
