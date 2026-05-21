const axios = require('axios');

const PRESTO_HOST = process.env.PRESTO_HOST || 'localhost';
const PRESTO_PORT = process.env.PRESTO_PORT || 8080;
const PRESTO_URL = `http://${PRESTO_HOST}:${PRESTO_PORT}/v1/statement`;

// 只允许字母、数字、下划线、点号
const IDENTIFIER_RE = /^[a-zA-Z0-9_.]+$/;

function validateIdentifier(value, field) {
  if (!value || typeof value !== 'string') {
    return { valid: false, error: `${field} is required` };
  }
  if (!IDENTIFIER_RE.test(value)) {
    return { valid: false, error: `${field} contains invalid characters` };
  }
  return { valid: true };
}

async function routes(fastify, options) {
  // Get catalogs
  fastify.get('/catalogs', async (request, reply) => {
    try {
      const result = await executePrestoQuery('SHOW CATALOGS', 'system', 'information_schema');
      return result.data.map(row => row[0]);
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get schemas
  fastify.get('/schemas', async (request, reply) => {
    const { catalog = 'hive' } = request.query;
    const v = validateIdentifier(catalog, 'catalog');
    if (!v.valid) return reply.code(400).send({ error: v.error });

    try {
      const result = await executePrestoQuery(
        `SHOW SCHEMAS FROM "${catalog}"`, catalog, 'information_schema'
      );
      return result.data.map(row => row[0]).filter(s => s !== 'information_schema');
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get tables
  fastify.get('/tables', async (request, reply) => {
    const { catalog = 'hive', schema = 'default' } = request.query;
    const vc = validateIdentifier(catalog, 'catalog');
    if (!vc.valid) return reply.code(400).send({ error: vc.error });
    const vs = validateIdentifier(schema, 'schema');
    if (!vs.valid) return reply.code(400).send({ error: vs.error });

    try {
      const result = await executePrestoQuery(
        `SHOW TABLES FROM "${catalog}".${schema}`, catalog, schema
      );
      return result.data.map(row => ({ name: row[0], type: 'TABLE' }));
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get table detail
  fastify.get('/tables/:catalog/:schema/:table', async (request, reply) => {
    const { catalog, schema, table } = request.params;
    for (const [k, v] of Object.entries({ catalog, schema, table })) {
      const check = validateIdentifier(v, k);
      if (!check.valid) return reply.code(400).send({ error: check.error });
    }

    try {
      // Get columns via DESCRIBE
      const columnsResult = await executePrestoQuery(
        `DESCRIBE "${catalog}".${schema}.${table}`, catalog, schema
      );
      const columns = columnsResult.data.map(row => ({
        name: row[0],
        type: row[1],
        nullable: null,
        comment: row[3] || null,
      }));

      // Get sample data
      const sampleResult = await executePrestoQuery(
        `SELECT * FROM "${catalog}".${schema}.${table} LIMIT 100`, catalog, schema
      );

      // Get DDL via SHOW CREATE TABLE
      let ddl = null;
      try {
        const ddlResult = await executePrestoQuery(
          `SHOW CREATE TABLE "${catalog}".${schema}.${table}`, catalog, schema
        );
        ddl = ddlResult.data[0] ? ddlResult.data[0][0] : null;
      } catch (e) {
        // SHOW CREATE TABLE may not work for all connectors
      }

      return {
        catalog,
        schema,
        table,
        columns,
        sample: {
          columns: sampleResult.columns,
          data: sampleResult.data,
        },
        ddl,
      };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get columns
  fastify.get('/columns', async (request, reply) => {
    const { catalog = 'hive', schema = 'default', table } = request.query;
    if (!table) {
      return reply.code(400).send({ error: 'table is required' });
    }
    for (const [k, v] of Object.entries({ catalog, schema, table })) {
      const check = validateIdentifier(v, k);
      if (!check.valid) return reply.code(400).send({ error: check.error });
    }

    try {
      const result = await executePrestoQuery(
        `DESCRIBE "${catalog}".${schema}.${table}`, catalog, schema
      );
      return result.data.map(row => ({
        name: row[0],
        type: row[1],
        nullable: null,
        comment: row[3] || null,
      }));
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });
}

async function executePrestoQuery(sql, catalog = 'system', schema = 'jdbc') {
  const response = await axios.post(PRESTO_URL, sql, {
    headers: {
      'X-Presto-Catalog': catalog,
      'X-Presto-Schema': schema,
      'X-Presto-User': 'bigdata',
      'Content-Type': 'text/plain',
    },
    timeout: 30000,
  });

  return fetchAllResults(response.data);
}

async function fetchAllResults(initialData) {
  let data = initialData;
  let columns = data.columns ? data.columns.map(c => c.name) : [];
  const rows = [];

  while (data.nextUri) {
    if (data.data) {
      rows.push(...data.data);
    }
    if (data.columns) {
      columns = data.columns.map(c => c.name);
    }
    if (data.error) {
      throw new Error(data.error.message || 'Query failed');
    }
    const resp = await axios.get(data.nextUri, {
      headers: { 'X-Presto-User': 'bigdata' },
      timeout: 30000,
    });
    data = resp.data;
  }

  if (data.data) {
    rows.push(...data.data);
  }
  if (data.columns) {
    columns = data.columns.map(c => c.name);
  }
  if (data.error) {
    throw new Error(data.error.message || 'Query failed');
  }

  return { columns, data: rows };
}

module.exports = routes;
