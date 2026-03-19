import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

export async function initializeDatabase() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS clients (
        id SERIAL PRIMARY KEY,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(20),
        address TEXT,
        city VARCHAR(100),
        state VARCHAR(2) DEFAULT 'TX',
        zip_code VARCHAR(10),
        insurance_company VARCHAR(255),
        policy_number VARCHAR(100),
        claim_number VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS appraisals (
        id SERIAL PRIMARY KEY,
        client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
        property_address TEXT NOT NULL,
        property_city VARCHAR(100),
        property_state VARCHAR(2) DEFAULT 'TX',
        property_zip VARCHAR(10),
        loss_date DATE,
        loss_type VARCHAR(100),
        status VARCHAR(50) DEFAULT 'draft',
        demand_letter_sent_date TIMESTAMP,
        demand_letter_signed_date TIMESTAMP,
        submitted_to_carrier_date TIMESTAMP,
        carrier_appraiser_name VARCHAR(255),
        carrier_appraiser_email VARCHAR(255),
        carrier_appraiser_phone VARCHAR(20),
        carrier_appraiser_selected_date TIMESTAMP,
        inspection_scheduled_date TIMESTAMP,
        inspection_completed_date TIMESTAMP,
        estimate_amount DECIMAL(10, 2),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_appraisals_status ON appraisals(status)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        document_type VARCHAR(50) NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER,
        mime_type VARCHAR(100),
        is_signed BOOLEAN DEFAULT FALSE,
        signed_date TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS emails (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        email_type VARCHAR(50),
        from_email VARCHAR(255),
        to_email VARCHAR(255),
        subject TEXT,
        body TEXT,
        sent_date TIMESTAMP,
        received_date TIMESTAMP,
        status VARCHAR(20) DEFAULT 'pending',
        error_message TEXT,
        message_id VARCHAR(255),
        parsed_data JSONB,
        is_carrier_response BOOLEAN DEFAULT FALSE,
        carrier_appraiser_detected BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS inspections (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        scheduled_date TIMESTAMP,
        completed_date TIMESTAMP,
        inspector_name VARCHAR(255),
        status VARCHAR(50) DEFAULT 'scheduled',
        inspection_data JSONB,
        notes TEXT,
        google_calendar_event_id VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS inspection_forms (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        form_fields JSONB NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS estimates (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        line_items JSONB NOT NULL,
        subtotal DECIMAL(10, 2) NOT NULL,
        tax DECIMAL(10, 2) DEFAULT 0,
        total DECIMAL(10, 2) NOT NULL,
        status VARCHAR(50) DEFAULT 'draft',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE appraisals ADD COLUMN IF NOT EXISTS signature_token VARCHAR(255) UNIQUE;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE appraisals ADD COLUMN IF NOT EXISTS signature_data TEXT;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE appraisals ADD COLUMN IF NOT EXISTS signature_name VARCHAR(255);
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE appraisals ADD COLUMN IF NOT EXISTS carrier_email_used VARCHAR(255);
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS signatures (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        signer_name VARCHAR(255) NOT NULL,
        signature_data TEXT NOT NULL,
        ip_address VARCHAR(50),
        user_agent TEXT,
        signed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS carriers (
        id SERIAL PRIMARY KEY,
        company_name VARCHAR(255) NOT NULL,
        email_address VARCHAR(255),
        phone VARCHAR(50),
        notes TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE carriers ALTER COLUMN phone TYPE VARCHAR(50);
      EXCEPTION
        WHEN others THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE carriers DROP CONSTRAINT IF EXISTS carriers_company_name_key;
      EXCEPTION
        WHEN undefined_object THEN NULL;
      END $$;
    `);
    
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS carriers_org_name_unique 
      ON carriers(organization_id, company_name)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS default_carrier_seeds (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
        version INTEGER NOT NULL,
        seeded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(organization_id, version)
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS incoming_email_notifications (
        id SERIAL PRIMARY KEY,
        gmail_message_id VARCHAR(255) UNIQUE NOT NULL,
        from_email VARCHAR(255),
        subject TEXT,
        body TEXT,
        received_date TIMESTAMP,
        matched_appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        matched_claim_number VARCHAR(100),
        matched_insured_name VARCHAR(255),
        status VARCHAR(50) DEFAULT 'pending',
        added_to_file BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_incoming_notifications_status 
      ON incoming_email_notifications(status)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS inspection_availability (
        id SERIAL PRIMARY KEY,
        day_of_week INTEGER NOT NULL,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT check_day_of_week CHECK (day_of_week >= 0 AND day_of_week <= 6)
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_settings (
        id SERIAL PRIMARY KEY,
        full_name VARCHAR(255),
        email VARCHAR(255),
        company_name VARCHAR(255),
        phone VARCHAR(20),
        address TEXT,
        city VARCHAR(100),
        state VARCHAR(2) DEFAULT 'TX',
        zip_code VARCHAR(10),
        gmail_connected BOOLEAN DEFAULT FALSE,
        google_calendar_connected BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      INSERT INTO user_settings (id, full_name, email, company_name)
      SELECT 1, 'User', '', 'My Appraisal Company'
      WHERE NOT EXISTS (SELECT 1 FROM user_settings WHERE id = 1)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS google_oauth_tokens (
        id SERIAL PRIMARY KEY,
        access_token TEXT NOT NULL,
        refresh_token TEXT,
        token_type VARCHAR(50),
        expiry_date BIGINT,
        scope TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      INSERT INTO google_oauth_tokens (id, access_token)
      SELECT 1, 'placeholder'
      WHERE NOT EXISTS (SELECT 1 FROM google_oauth_tokens WHERE id = 1)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS organizations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        first_name VARCHAR(100),
        last_name VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS organization_users (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        role VARCHAR(50) DEFAULT 'user',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(organization_id, user_id)
      )
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE organization_users ADD COLUMN IF NOT EXISTS invite_token VARCHAR(255);
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE organization_users ADD COLUMN IF NOT EXISTS invited_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE organization_users ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_invitations (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
        email VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'user',
        invite_token VARCHAR(255) NOT NULL UNIQUE,
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        appraisal_ids JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        accepted_at TIMESTAMP,
        expires_at TIMESTAMP NOT NULL
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_user_invitations_token ON user_invitations(invite_token)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS appraisal_access (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        can_edit BOOLEAN DEFAULT TRUE,
        granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, appraisal_id)
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_appraisal_access_user ON appraisal_access(user_id)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_appraisal_access_appraisal ON appraisal_access(appraisal_id)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS notes (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
        author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        body TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_notes_appraisal ON notes(appraisal_id, created_at DESC)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_notes_organization ON notes(organization_id, created_at DESC)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS note_mentions (
        id SERIAL PRIMARY KEY,
        note_id INTEGER REFERENCES notes(id) ON DELETE CASCADE,
        mentioned_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        resolved BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_note_mentions_user ON note_mentions(mentioned_user_id, resolved, created_at)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
        recipient_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        source_note_id INTEGER REFERENCES notes(id) ON DELETE CASCADE,
        kind VARCHAR(50) DEFAULT 'mention',
        message TEXT NOT NULL,
        is_read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        read_at TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_user_id, is_read, created_at DESC)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_notifications_organization ON notifications(organization_id, created_at DESC)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_google_connections (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE UNIQUE,
        access_token TEXT,
        refresh_token TEXT,
        token_type VARCHAR(50),
        expires_at TIMESTAMP,
        scope TEXT,
        connected_email VARCHAR(255),
        gmail_enabled BOOLEAN DEFAULT FALSE,
        calendar_enabled BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS google_oauth_states (
        id SERIAL PRIMARY KEY,
        state_token VARCHAR(255) NOT NULL UNIQUE,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_oauth_states_token ON google_oauth_states(state_token)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        session_token VARCHAR(255) NOT NULL UNIQUE,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(session_token)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS appraisal_files (
        id SERIAL PRIMARY KEY,
        appraisal_id INTEGER REFERENCES appraisals(id) ON DELETE CASCADE,
        file_name VARCHAR(255) NOT NULL,
        original_name VARCHAR(255) NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER,
        mime_type VARCHAR(100),
        uploaded_by VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE clients ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE appraisals ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE carriers ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE inspection_availability ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      INSERT INTO organizations (id, name)
      SELECT 1, 'Default Organization'
      WHERE NOT EXISTS (SELECT 1 FROM organizations WHERE id = 1)
    `);
    
    await client.query(`
      UPDATE clients SET organization_id = 1
      WHERE organization_id IS NULL
    `);
    
    await client.query(`
      UPDATE appraisals SET organization_id = 1
      WHERE organization_id IS NULL
    `);
    
    await client.query(`
      UPDATE carriers SET organization_id = 1
      WHERE organization_id IS NULL
    `);
    
    await client.query(`
      UPDATE inspection_availability SET organization_id = 1
      WHERE organization_id IS NULL
    `);
    
    await client.query(`
      UPDATE organization_users 
      SET role = 'owner', accepted_at = created_at
      WHERE role = 'user' AND accepted_at IS NULL
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS roof_scopes (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        roof_type VARCHAR(100),
        shingle_type VARCHAR(100),
        hip_ridge_profile VARCHAR(100),
        pitch VARCHAR(50),
        layers_of_shingles INTEGER,
        underlayment_type VARCHAR(100),
        ridge_vent BOOLEAN,
        ridge_vent_linear_ft DECIMAL(10, 2),
        turtle_vents_count INTEGER,
        pipe_jacks_count INTEGER,
        rain_stacks_count INTEGER,
        satellite_dish_present BOOLEAN,
        valley_metal_present BOOLEAN,
        valley_metal_linear_ft DECIMAL(10, 2),
        decking_thickness VARCHAR(50),
        decking_condition_notes TEXT,
        other_roof_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS elevation_scopes (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        side VARCHAR(50) CHECK (side IN ('front', 'right', 'rear', 'left')),
        window_screens_count INTEGER,
        solar_screens_count INTEGER,
        downspouts_count INTEGER,
        downspouts_total_linear_ft DECIMAL(10, 2),
        gutters_present BOOLEAN,
        gutters_total_linear_ft DECIMAL(10, 2),
        siding_type VARCHAR(100),
        siding_damage_notes TEXT,
        other_observations TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS fence_scopes (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        height_ft DECIMAL(10, 2),
        needs_stain_or_paint BOOLEAN,
        paint_or_stain_both_sides BOOLEAN,
        overall_notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS fence_sections (
        id SERIAL PRIMARY KEY,
        fence_scope_id INTEGER REFERENCES fence_scopes(id) ON DELETE CASCADE,
        section_label VARCHAR(100),
        length_ft DECIMAL(10, 2),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS misc_scopes (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        item_name VARCHAR(255),
        description TEXT,
        quantity DECIMAL(10, 2),
        unit VARCHAR(50),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS inspection_field_statuses (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        field_name VARCHAR(255) NOT NULL,
        section VARCHAR(100) NOT NULL,
        status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'filled', 'na', 'unknown')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(inspection_id, field_name, section)
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_roof_scopes_inspection ON roof_scopes(inspection_id)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_elevation_scopes_inspection ON elevation_scopes(inspection_id)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_fence_scopes_inspection ON fence_scopes(inspection_id)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_misc_scopes_inspection ON misc_scopes(inspection_id)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_field_statuses_inspection ON inspection_field_statuses(inspection_id, status)
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE inspections ADD COLUMN IF NOT EXISTS general_notes TEXT;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE inspections ADD COLUMN IF NOT EXISTS companycam_project_id VARCHAR(255);
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE inspections ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT FALSE;
      EXCEPTION
        WHEN duplicate_column THEN NULL;
      END $$;
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS xactimate_price_list (
        id SERIAL PRIMARY KEY,
        cat VARCHAR(50),
        sel VARCHAR(50),
        description TEXT,
        unit VARCHAR(20),
        unit_cost DECIMAL(10, 2),
        activity VARCHAR(100),
        group_code VARCHAR(50),
        group_description VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS scope_items (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        price_list_id INTEGER REFERENCES xactimate_price_list(id),
        cat VARCHAR(50),
        sel VARCHAR(50),
        description TEXT,
        quantity DECIMAL(10, 2),
        unit VARCHAR(20),
        area_type VARCHAR(100),
        area_label VARCHAR(255),
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    // New damage-centric inspection tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS damage_components (
        id SERIAL PRIMARY KEY,
        category VARCHAR(100) NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        quantity_unit VARCHAR(50),
        quantity_label VARCHAR(100),
        required_fields JSONB,
        default_attributes JSONB,
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_damage_components_category ON damage_components(category, is_active)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS inspection_damages (
        id SERIAL PRIMARY KEY,
        inspection_id INTEGER REFERENCES inspections(id) ON DELETE CASCADE,
        component_id INTEGER REFERENCES damage_components(id),
        category VARCHAR(100) NOT NULL,
        component_name VARCHAR(255) NOT NULL,
        quantity DECIMAL(10, 2),
        quantity_unit VARCHAR(50),
        attributes JSONB,
        notes TEXT,
        severity VARCHAR(50),
        photo_refs JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_inspection_damages_inspection ON inspection_damages(inspection_id)
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_inspection_damages_component ON inspection_damages(component_id)
    `);
    
    await client.query(`
      CREATE TABLE IF NOT EXISTS component_scope_rules (
        id SERIAL PRIMARY KEY,
        component_id INTEGER REFERENCES damage_components(id) ON DELETE CASCADE,
        price_list_id INTEGER REFERENCES xactimate_price_list(id),
        quantity_multiplier DECIMAL(10, 4) DEFAULT 1.0,
        attribute_conditions JSONB,
        notes_template TEXT,
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_component_scope_rules_component ON component_scope_rules(component_id)
    `);
    
    await client.query('COMMIT');
    console.log('Database initialized successfully');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error initializing database:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Import seedDamageComponents function
import { seedDamageComponents } from './seedDamageComponents.js';

// Initialize database and seed damage components
initializeDatabase()
  .then(() => seedDamageComponents())
  .catch(console.error);
