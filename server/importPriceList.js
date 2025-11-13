import fs from 'fs';
import { parse } from 'csv-parse';
import { pool } from './db.js';

async function importPriceList() {
  const csvPath = '../attached_assets/Book1_1763012754500.csv';
  
  const parser = fs
    .createReadStream(csvPath)
    .pipe(parse({
      columns: true,
      skip_empty_lines: true
    }));

  let imported = 0;
  const batchSize = 50;
  let batch = [];

  for await (const row of parser) {
    batch.push({
      cat: row.Cat,
      sel: row.Sel,
      description: row.Desc,
      unit: row.Unit,
      unit_cost: parseFloat(row['Unit Cost']) || 0,
      activity: row.Activity,
      group_code: row['Group Code'],
      group_description: row['Group Description']
    });

    if (batch.length >= batchSize) {
      await insertBatch(batch);
      imported += batch.length;
      console.log(`Imported ${imported} rows...`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    await insertBatch(batch);
    imported += batch.length;
  }

  console.log(`Total imported: ${imported} price list items`);
  process.exit(0);
}

async function insertBatch(batch) {
  const values = batch.map((item, idx) => {
    const offset = idx * 8;
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8})`;
  }).join(',');

  const params = batch.flatMap(item => [
    item.cat,
    item.sel,
    item.description,
    item.unit,
    item.unit_cost,
    item.activity,
    item.group_code,
    item.group_description
  ]);

  await pool.query(`
    INSERT INTO xactimate_price_list (cat, sel, description, unit, unit_cost, activity, group_code, group_description)
    VALUES ${values}
  `, params);
}

import('dotenv').then(dotenv => dotenv.config()).then(() => {
  importPriceList().catch(err => {
    console.error('Import failed:', err);
    process.exit(1);
  });
});
