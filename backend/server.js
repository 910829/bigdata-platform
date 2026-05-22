const fastify = require('fastify')({ logger: true });
const cors = require('@fastify/cors');
const multipart = require('@fastify/multipart');
const { Pool } = require('pg');

// Environment variables
const PG_HOST = process.env.PG_HOST || 'localhost';
const PG_PORT = process.env.PG_PORT || 5432;
const PG_USER = process.env.PG_USER || 'bigdata';
const PG_PASSWORD = process.env.PG_PASSWORD || 'bigdata123';
const PG_DB = process.env.PG_DB || 'bigdata_platform';
const PORT = process.env.PORT || 3001;

// PostgreSQL pool
const pgPool = new Pool({
  host: PG_HOST,
  port: PG_PORT,
  user: PG_USER,
  password: PG_PASSWORD,
  database: PG_DB,
});

// Register plugins
fastify.register(cors, { origin: '*' });
fastify.register(multipart);

// Decorate fastify with pg pool
fastify.decorate('pg', pgPool);

// Health check
fastify.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

// Register routes
fastify.register(require('./routes/sql'), { prefix: '/api/sql' });
fastify.register(require('./routes/metadata'), { prefix: '/api/metadata' });
fastify.register(require('./routes/dolphin'), { prefix: '/api/dolphin' });
fastify.register(require('./routes/hdfs'), { prefix: '/api/hdfs' });
fastify.register(require('./routes/scripts'), { prefix: '/api/scripts' });
fastify.register(require('./routes/settings'), { prefix: '/api/settings' });
fastify.register(require('./routes/upload'), { prefix: '/api/upload' });
fastify.register(require('./routes/datasource'), { prefix: '/api/datasources' });
fastify.register(require('./routes/syncJob'), { prefix: '/api/sync-jobs' });

// Start server
const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    fastify.log.info(`Server listening on port ${PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
