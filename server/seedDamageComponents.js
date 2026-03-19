import { pool } from './db.js';

export async function seedDamageComponents() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Check if already seeded
    const existingCount = await client.query('SELECT COUNT(*) FROM damage_components');
    if (parseInt(existingCount.rows[0].count) > 0) {
      console.log('Damage components already seeded, skipping...');
      await client.query('COMMIT');
      return;
    }
    
    const components = [
      // ROOF COMPONENTS
      {
        category: 'Roof',
        name: 'Roof Surface - Composition Shingles',
        description: 'Composition shingle roof replacement',
        quantity_unit: 'SQ',
        quantity_label: 'Roof Squares',
        required_fields: JSON.stringify(['quantity', 'shingleGrade', 'includeUnderlayment']),
        default_attributes: JSON.stringify({ shingleGrade: 'laminated', includeUnderlayment: true }),
        sort_order: 1
      },
      {
        category: 'Roof',
        name: 'Ridge Cap',
        description: 'Ridge cap replacement',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity']),
        default_attributes: JSON.stringify({}),
        sort_order: 2
      },
      {
        category: 'Roof',
        name: 'Valley Flashing',
        description: 'Valley flashing replacement',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity', 'material']),
        default_attributes: JSON.stringify({ material: 'metal' }),
        sort_order: 3
      },
      {
        category: 'Roof',
        name: 'Drip Edge',
        description: 'Drip edge replacement',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity']),
        default_attributes: JSON.stringify({}),
        sort_order: 4
      },
      {
        category: 'Roof',
        name: 'Turtle Vent',
        description: 'Roof turtle vent replacement',
        quantity_unit: 'EA',
        quantity_label: 'Number of Vents',
        required_fields: JSON.stringify(['quantity']),
        default_attributes: JSON.stringify({}),
        sort_order: 5
      },
      {
        category: 'Roof',
        name: 'Pipe Jack/Boot',
        description: 'Pipe jack/boot replacement',
        quantity_unit: 'EA',
        quantity_label: 'Number of Pipe Jacks',
        required_fields: JSON.stringify(['quantity', 'material', 'painted']),
        default_attributes: JSON.stringify({ material: 'metal', painted: false }),
        sort_order: 6
      },
      
      // SIDING COMPONENTS
      {
        category: 'Siding',
        name: 'Vinyl Siding',
        description: 'Vinyl siding replacement',
        quantity_unit: 'SQ',
        quantity_label: 'Squares',
        required_fields: JSON.stringify(['quantity', 'elevation']),
        default_attributes: JSON.stringify({ elevation: 'front' }),
        sort_order: 10
      },
      {
        category: 'Siding',
        name: 'Hardie/Fiber Cement Siding',
        description: 'Fiber cement siding replacement',
        quantity_unit: 'SQ',
        quantity_label: 'Squares',
        required_fields: JSON.stringify(['quantity', 'elevation']),
        default_attributes: JSON.stringify({ elevation: 'front' }),
        sort_order: 11
      },
      {
        category: 'Siding',
        name: 'Wood Siding',
        description: 'Wood siding replacement',
        quantity_unit: 'SQ',
        quantity_label: 'Squares',
        required_fields: JSON.stringify(['quantity', 'elevation']),
        default_attributes: JSON.stringify({ elevation: 'front' }),
        sort_order: 12
      },
      
      // TRIM & FASCIA
      {
        category: 'Trim',
        name: 'Fascia Board',
        description: 'Fascia board replacement',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity', 'width']),
        default_attributes: JSON.stringify({ width: '1x6' }),
        sort_order: 20
      },
      {
        category: 'Trim',
        name: 'Soffit',
        description: 'Soffit replacement',
        quantity_unit: 'SF',
        quantity_label: 'Square Feet',
        required_fields: JSON.stringify(['quantity', 'material']),
        default_attributes: JSON.stringify({ material: 'vinyl' }),
        sort_order: 21
      },
      
      // WINDOWS
      {
        category: 'Windows',
        name: 'Window - Single Hung',
        description: 'Single hung window replacement',
        quantity_unit: 'EA',
        quantity_label: 'Number of Windows',
        required_fields: JSON.stringify(['quantity', 'width', 'height']),
        default_attributes: JSON.stringify({ width: 36, height: 60 }),
        sort_order: 30
      },
      {
        category: 'Windows',
        name: 'Window - Double Hung',
        description: 'Double hung window replacement',
        quantity_unit: 'EA',
        quantity_label: 'Number of Windows',
        required_fields: JSON.stringify(['quantity', 'width', 'height']),
        default_attributes: JSON.stringify({ width: 36, height: 60 }),
        sort_order: 31
      },
      {
        category: 'Windows',
        name: 'Window Screen',
        description: 'Window screen replacement',
        quantity_unit: 'EA',
        quantity_label: 'Number of Screens',
        required_fields: JSON.stringify(['quantity']),
        default_attributes: JSON.stringify({}),
        sort_order: 32
      },
      
      // GUTTERS
      {
        category: 'Gutters',
        name: 'Gutter - 5" K-Style',
        description: '5-inch K-style gutter replacement',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity', 'material']),
        default_attributes: JSON.stringify({ material: 'aluminum' }),
        sort_order: 40
      },
      {
        category: 'Gutters',
        name: 'Downspout',
        description: 'Downspout replacement',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity']),
        default_attributes: JSON.stringify({}),
        sort_order: 41
      },
      
      // FENCING
      {
        category: 'Fence',
        name: 'Wood Fence - 6ft Privacy',
        description: '6-foot wood privacy fence',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity']),
        default_attributes: JSON.stringify({}),
        sort_order: 50
      },
      {
        category: 'Fence',
        name: 'Fence Gate',
        description: 'Fence gate replacement',
        quantity_unit: 'EA',
        quantity_label: 'Number of Gates',
        required_fields: JSON.stringify(['quantity', 'width']),
        default_attributes: JSON.stringify({ width: 4 }),
        sort_order: 51
      },
      
      // PAINT
      {
        category: 'Paint',
        name: 'Exterior Paint - Siding',
        description: 'Exterior siding painting',
        quantity_unit: 'SF',
        quantity_label: 'Square Feet',
        required_fields: JSON.stringify(['quantity', 'coats']),
        default_attributes: JSON.stringify({ coats: 2 }),
        sort_order: 60
      },
      {
        category: 'Paint',
        name: 'Exterior Paint - Trim',
        description: 'Exterior trim painting',
        quantity_unit: 'LF',
        quantity_label: 'Linear Feet',
        required_fields: JSON.stringify(['quantity', 'coats']),
        default_attributes: JSON.stringify({ coats: 2 }),
        sort_order: 61
      }
    ];
    
    for (const component of components) {
      await client.query(
        `INSERT INTO damage_components 
         (category, name, description, quantity_unit, quantity_label, required_fields, default_attributes, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          component.category,
          component.name,
          component.description,
          component.quantity_unit,
          component.quantity_label,
          component.required_fields,
          component.default_attributes,
          component.sort_order
        ]
      );
    }
    
    console.log(`Seeded ${components.length} damage components`);
    
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error seeding damage components:', error);
    throw error;
  } finally {
    client.release();
  }
}
