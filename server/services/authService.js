import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { pool } from '../db.js';
import { seedDefaultCarriers } from './carrierSeedService.js';

const SALT_ROUNDS = 10;
const SESSION_DURATION_DAYS = 30;

export async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

export async function createSession(userId) {
  const sessionToken = generateSessionToken();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DURATION_DAYS);

  await pool.query(`
    INSERT INTO sessions (session_token, user_id, expires_at)
    VALUES ($1, $2, $3)
  `, [sessionToken, userId, expiresAt]);

  return { sessionToken, expiresAt };
}

export async function getSessionUser(sessionToken) {
  if (!sessionToken) return null;

  const result = await pool.query(`
    SELECT u.*, s.session_token, s.expires_at
    FROM users u
    JOIN sessions s ON u.id = s.user_id
    WHERE s.session_token = $1 AND s.expires_at > NOW()
  `, [sessionToken]);

  if (result.rows.length === 0) return null;

  return result.rows[0];
}

export async function getUserOrganizations(userId) {
  const result = await pool.query(`
    SELECT o.*, ou.role, ou.status
    FROM organizations o
    JOIN organization_users ou ON o.id = ou.organization_id
    WHERE ou.user_id = $1 AND ou.status = 'active'
  `, [userId]);

  return result.rows;
}

export async function deleteSession(sessionToken) {
  await pool.query(`
    DELETE FROM sessions WHERE session_token = $1
  `, [sessionToken]);
}

export async function createUser(email, password, firstName, lastName) {
  const passwordHash = await hashPassword(password);

  const result = await pool.query(`
    INSERT INTO users (email, password_hash, first_name, last_name)
    VALUES ($1, $2, $3, $4)
    RETURNING id, email, first_name, last_name, created_at
  `, [email, passwordHash, firstName, lastName]);

  return result.rows[0];
}

export async function createOrganization(name, creatorUserId) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orgResult = await client.query(`
      INSERT INTO organizations (name)
      VALUES ($1)
      RETURNING *
    `, [name]);

    const organization = orgResult.rows[0];

    await client.query(`
      INSERT INTO organization_users (organization_id, user_id, role, status)
      VALUES ($1, $2, 'admin', 'active')
    `, [organization.id, creatorUserId]);

    await seedDefaultCarriers(client, organization.id);

    await client.query('COMMIT');

    return organization;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
