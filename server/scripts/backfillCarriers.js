import { pool } from '../db.js';
import { backfillCarriersForOrganization } from '../services/carrierSeedService.js';

async function backfillAllOrganizations() {
  const client = await pool.connect();
  
  try {
    const orgsResult = await client.query(`
      SELECT o.id, o.name
      FROM organizations o
      WHERE NOT EXISTS (
        SELECT 1 FROM default_carrier_seeds dcs
        WHERE dcs.organization_id = o.id AND dcs.version = 1
      )
      ORDER BY o.id
    `);

    console.log(`Found ${orgsResult.rows.length} organizations to backfill`);

    for (const org of orgsResult.rows) {
      console.log(`\nBackfilling carriers for organization: ${org.name} (ID: ${org.id})`);
      
      await client.query('BEGIN');
      
      try {
        const result = await backfillCarriersForOrganization(client, org.id);
        await client.query('COMMIT');
        
        if (result.skipped) {
          console.log(`  ✓ Already seeded`);
        } else {
          console.log(`  ✓ Imported ${result.imported} carriers`);
        }
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`  ✗ Failed: ${error.message}`);
      }
    }

    console.log('\nBackfill complete!');
  } catch (error) {
    console.error('Backfill failed:', error);
  } finally {
    client.release();
    await pool.end();
  }
}

backfillAllOrganizations();
