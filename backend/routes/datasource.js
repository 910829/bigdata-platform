const crypto = require('crypto');
const { Client: PgClient } = require('pg');
const axios = require('axios');

const ENCRYPTION_KEY = process.env.DS_ENCRYPTION_KEY || 'bigdata-platform-default-key-32chars!!';
if (!process.env.DS_ENCRYPTION_KEY) {
  console.warn('Warning: DS_ENCRYPTION_KEY not set, using default development key. DO NOT use this in production.');
}
const KEY_BUFFER = Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32));

const SENSITIVE_KEYS = new Set(['password', 'secretkey', 'token', 'accesskey', 'secret_key', 'access_key']);

function encrypt(text) {
  if (!text) return '';
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', KEY_BUFFER, iv);
  let encrypted = cipher.update(text);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(text) {
  if (!text) return '';
  const parts = text.split(':');
  if (parts.length !== 2) return text;
  const iv = Buffer.from(parts[0], 'hex');
  const encrypted = Buffer.from(parts[1], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', KEY_BUFFER, iv);
  let decrypted = decipher.update(encrypted);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString();
}

function maskConfig(config) {
  const masked = { ...config };
  for (const key of Object.keys(masked)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      masked[key] = '********';
    }
  }
  return masked;
}

async function testConnection(type, config) {
  if (type === 'postgres') {
    const client = new PgClient({
      host: config.host,
      port: config.port || 5432,
      database: config.database,
      user: config.username,
      password: config.password,
      connectionTimeoutMillis: 10000,
    });
    try {
      await client.connect();
      await client.query('SELECT 1');
      await client.end();
      return { success: true };
    } catch (err) {
      if (client) await client.end().catch(() => {});
      return { success: false, error: err.message };
    }
  }

  if (type === 'mysql') {
    let mysql;
    try {
      mysql = require('mysql2/promise');
    } catch {
      return { success: false, error: 'mysql2 driver not installed. Run: npm install mysql2' };
    }
    try {
      const conn = await mysql.createConnection({
        host: config.host,
        port: config.port || 3306,
        database: config.database,
        user: config.username,
        password: config.password,
        connectTimeout: 10000,
      });
      await conn.execute('SELECT 1');
      await conn.end();
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  if (type === 'mongodb') {
    let MongoClient;
    try {
      const mongodb = require('mongodb');
      MongoClient = mongodb.MongoClient;
    } catch {
      return { success: false, error: 'mongodb driver not installed. Run: npm install mongodb' };
    }
    const uri = config.uri || `mongodb://${config.username}:${config.password}@${config.host}:${config.port || 27017}/${config.database}`;
    try {
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
      await client.connect();
      await client.db(config.database).command({ ping: 1 });
      await client.close();
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  if (type === 'kafka') {
    return { success: false, error: 'Kafka connection test not yet implemented' };
  }

  if (type === 's3') {
    return { success: false, error: 'S3 connection test not yet implemented' };
  }

  if (type === 'api') {
    const axios = require('axios');
    try {
      const res = await axios.get(config.baseUrl, { timeout: 10000 });
      return { success: true, status: res.status };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  return { success: false, error: `Unsupported datasource type: ${type}` };
}

async function routes(fastify, options) {
  // GET /datasources
  fastify.get('/', async (request, reply) => {
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        'SELECT id, name, type, description, config, created_at, updated_at FROM data_sources ORDER BY created_at DESC'
      );
      return result.rows.map((row) => ({
        ...row,
        config: maskConfig(row.config),
      }));
    } finally {
      client.release();
    }
  });

  // GET /datasources/:id
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('SELECT * FROM data_sources WHERE id = $1', [id]);
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Data source not found' });
      }
      const row = result.rows[0];
      const config = { ...row.config };
      if (config.password) config.password = decrypt(config.password);
      return { ...row, config };
    } finally {
      client.release();
    }
  });

  // POST /datasources
  fastify.post('/', async (request, reply) => {
    const { name, type, description, config } = request.body || {};
    if (!name || !type) {
      return reply.code(400).send({ error: 'name and type are required' });
    }
    if (!config || typeof config !== 'object') {
      return reply.code(400).send({ error: 'config is required' });
    }

    const saveConfig = { ...config };
    if (saveConfig.password) saveConfig.password = encrypt(saveConfig.password);

    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        `INSERT INTO data_sources (name, type, description, config)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [name, type, description || '', JSON.stringify(saveConfig)]
      );
      const row = result.rows[0];
      return { ...row, config: maskConfig(row.config) };
    } catch (err) {
      if (err.code === '23505') {
        return reply.code(409).send({ error: 'Data source name already exists' });
      }
      throw err;
    } finally {
      client.release();
    }
  });

  // PUT /datasources/:id
  fastify.put('/:id', async (request, reply) => {
    const { id } = request.params;
    const { name, type, description, config } = request.body || {};

    const client = await fastify.pg.connect();
    try {
      const existing = await client.query('SELECT * FROM data_sources WHERE id = $1', [id]);
      if (existing.rows.length === 0) {
        return reply.code(404).send({ error: 'Data source not found' });
      }

      const oldRow = existing.rows[0];
      const saveConfig = config ? { ...config } : { ...oldRow.config };
      if (config && config.password && config.password !== '********') {
        saveConfig.password = encrypt(config.password);
      } else if (config && config.password === '********') {
        // keep old password
        saveConfig.password = oldRow.config.password;
      }

      const result = await client.query(
        `UPDATE data_sources SET
          name = COALESCE($1, name),
          type = COALESCE($2, type),
          description = COALESCE($3, description),
          config = COALESCE($4, config),
          updated_at = CURRENT_TIMESTAMP
         WHERE id = $5 RETURNING *`,
        [
          name || oldRow.name,
          type || oldRow.type,
          description !== undefined ? description : oldRow.description,
          JSON.stringify(saveConfig),
          id,
        ]
      );
      const row = result.rows[0];
      return { ...row, config: maskConfig(row.config) };
    } catch (err) {
      if (err.code === '23505') {
        return reply.code(409).send({ error: 'Data source name already exists' });
      }
      throw err;
    } finally {
      client.release();
    }
  });

  // DELETE /datasources/:id
  fastify.delete('/:id', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('DELETE FROM data_sources WHERE id = $1 RETURNING id', [id]);
      if (result.rowCount === 0) {
        return reply.code(404).send({ error: 'Data source not found' });
      }
      return { deleted: true };
    } finally {
      client.release();
    }
  });

  // POST /datasources/:id/test
  fastify.post('/:id/test', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('SELECT * FROM data_sources WHERE id = $1', [id]);
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Data source not found' });
      }
      const row = result.rows[0];
      const config = { ...row.config };
      if (config.password) config.password = decrypt(config.password);

      const testResult = await testConnection(row.type, config);
      return testResult;
    } finally {
      client.release();
    }
  });

  // POST /datasources/test (test without saving)
  fastify.post('/test', async (request, reply) => {
    const { type, config } = request.body || {};
    if (!type || !config) {
      return reply.code(400).send({ error: 'type and config are required' });
    }
    const testResult = await testConnection(type, config);
    return testResult;
  });
}

module.exports = routes;
