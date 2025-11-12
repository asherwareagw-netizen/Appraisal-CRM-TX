import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'csv-parse/sync';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CSV_PATH = path.join(__dirname, '../../attached_assets/SFY_Insurance_Contacts_FULL_1762900619650.csv');
const DEFAULT_CARRIER_VERSION = 1;

function loadCarrierData() {
  const csvContent = fs.readFileSync(CSV_PATH, 'utf-8');
  const records = parse(csvContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true
  });

  const carriers = [];
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  for (const record of records) {
    const company_name = record['IC Name']?.trim();
    const email_address = record['IC Main Email Address']?.trim() || null;
    const phone = record['IC Main Phone Number']?.trim() || null;
    const notes = record['IC Comment Box']?.trim() || null;

    if (!company_name || company_name === 'A') {
      continue;
    }

    if (email_address && !emailRegex.test(email_address)) {
      continue;
    }

    carriers.push({ company_name, email_address, phone, notes });
  }

  return carriers;
}

export async function seedDefaultCarriers(client, organizationId) {
  const alreadySeeded = await client.query(
    'SELECT 1 FROM default_carrier_seeds WHERE organization_id = $1 AND version = $2',
    [organizationId, DEFAULT_CARRIER_VERSION]
  );

  if (alreadySeeded.rows.length > 0) {
    console.log(`Organization ${organizationId} already has carrier seed version ${DEFAULT_CARRIER_VERSION}`);
    return { imported: 0, skipped: true };
  }

  const carriers = loadCarrierData();
  
  if (carriers.length === 0) {
    throw new Error('No valid carriers found in CSV');
  }

  const values = [];
  const params = [];
  let paramIndex = 1;

  for (const carrier of carriers) {
    values.push(`($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4})`);
    params.push(carrier.company_name, carrier.email_address, carrier.phone, carrier.notes, organizationId);
    paramIndex += 5;
  }

  const bulkInsertQuery = `
    INSERT INTO carriers (company_name, email_address, phone, notes, organization_id)
    VALUES ${values.join(', ')}
    ON CONFLICT (organization_id, company_name) DO NOTHING
  `;

  const result = await client.query(bulkInsertQuery, params);

  await client.query(
    'INSERT INTO default_carrier_seeds (organization_id, version) VALUES ($1, $2)',
    [organizationId, DEFAULT_CARRIER_VERSION]
  );

  console.log(`Seeded ${carriers.length} default carriers for organization ${organizationId}`);
  return { imported: carriers.length, skipped: false };
}

export async function backfillCarriersForOrganization(client, organizationId) {
  return seedDefaultCarriers(client, organizationId);
}
