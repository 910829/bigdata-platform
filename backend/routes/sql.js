const axios = require('axios');

const PRESTO_HOST = process.env.PRESTO_HOST || 'localhost';
const PRESTO_PORT = process.env.PRESTO_PORT || 8080;
const PRESTO_URL = `http://${PRESTO_HOST}:${PRESTO_PORT}/v1/statement`;

// 允许的只读SQL关键字
const ALLOWED_KEYWORDS = ['select', 'show', 'describe', 'explain', 'with', 'values'];
// 禁止的写操作关键字
const FORBIDDEN_KEYWORDS = [
  'insert', 'update', 'delete', 'drop', 'create', 'alter', 'grant', 'revoke',
  'truncate', 'merge', 'call', 'execute', 'prepare', 'deallocate',
  'add', 'jar', 'file', 'archive', 'role', 'user', 'schema', 'catalog',
  'table', 'view', 'function', 'materialized'
];

// 允许的DDL语句前缀正则
const DDL_ALLOWED_PATTERNS = [
  /^create\s+table/i,
  /^drop\s+table/i,
  /^alter\s+table/i,
  /^create\s+schema/i,
  /^drop\s+schema/i,
  /^create\s+view/i,
  /^drop\s+view/i,
];

function isReadOnlySql(sql) {
  if (!sql || typeof sql !== 'string') return false;

  // 去除单行注释
  let cleaned = sql.replace(/--[^\n]*/g, ' ');
  // 去除多行注释
  cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, ' ');
  // 去除字符串字面量（单引号）
  cleaned = cleaned.replace(/'[^']*'/g, ' ');
  // 去除反引号标识符
  cleaned = cleaned.replace(/`[^`]*`/g, ' ');

  // 提取第一个有效关键字
  const tokens = cleaned.split(/\s+/).filter(t => t.length > 0);
  if (tokens.length === 0) return false;

  const firstKeyword = tokens[0].toLowerCase();

  // 允许特定DDL语句
  for (const pattern of DDL_ALLOWED_PATTERNS) {
    if (pattern.test(cleaned)) {
      return true;
    }
  }

  // 检查是否以允许的关键字开头
  if (!ALLOWED_KEYWORDS.includes(firstKeyword)) {
    return false;
  }

  // SHOW / DESCRIBE 语句本身是只读的，跳过禁止关键字检查
  if (firstKeyword === 'show' || firstKeyword === 'describe') {
    return true;
  }

  // 检查整个SQL中是否包含禁止的关键字
  const allTokens = cleaned.toLowerCase().split(/\s+|\(|\)|,|;|\./).filter(t => t.length > 0);
  for (const token of allTokens) {
    if (FORBIDDEN_KEYWORDS.includes(token)) {
      return false;
    }
  }

  return true;
}

async function routes(fastify, options) {
  // Execute SQL
  fastify.post('/execute', async (request, reply) => {
    const { sql, catalog = 'hive', schema = 'default' } = request.body || {};
    // 只执行第一条语句（Presto 不支持多条）
    const firstSql = sql ? sql.split(';')[0].trim() : '';
    if (!firstSql) {
      return reply.code(400).send({ error: 'SQL is required' });
    }

    if (!isReadOnlySql(firstSql)) {
      return reply.code(403).send({ error: 'Only read-only SQL queries are allowed (SELECT, SHOW, DESCRIBE, EXPLAIN, WITH, VALUES)' });
    }

    const startTime = Date.now();
    let status = 'SUCCESS';
    let errorMessage = null;
    let rowsCount = 0;

    let prestoSql = firstSql;
    // 对 DDL 语句做 Hive -> Presto 类型映射
    const firstKeyword = firstSql.split(/\s+/)[0].toLowerCase();
    if (firstKeyword === 'create' || firstKeyword === 'alter') {
      prestoSql = prestoSql
        .replace(/\bSTRING\b/gi, 'VARCHAR')
        .replace(/\bFLOAT\b/gi, 'REAL');
    }

    try {
      const response = await axios.post(PRESTO_URL, prestoSql, {
        headers: {
          'X-Presto-Catalog': catalog,
          'X-Presto-Schema': schema,
          'X-Presto-User': 'bigdata',
          'Content-Type': 'text/plain',
        },
        timeout: 60000,
      });

      const result = await fetchAllResults(response.data);
      rowsCount = result.data ? result.data.length : 0;

      // Save to history (保存原始完整SQL)
      await saveHistory(fastify.pg, sql || firstSql, schema, status, Date.now() - startTime, rowsCount, errorMessage);

      return {
        columns: result.columns || [],
        data: result.data || [],
        duration: Date.now() - startTime,
        rows: rowsCount,
      };
    } catch (err) {
      status = 'FAILED';
      errorMessage = err.response?.data?.error?.message || err.message;

      await saveHistory(fastify.pg, sql || firstSql, schema, status, Date.now() - startTime, 0, errorMessage);

      return reply.code(500).send({
        error: errorMessage,
        duration: Date.now() - startTime,
      });
    }
  });

  // Query history
  fastify.get('/history', async (request) => {
    const { limit = 50 } = request.query;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        'SELECT * FROM query_history ORDER BY executed_at DESC LIMIT $1',
        [limit]
      );
      return result.rows;
    } finally {
      client.release();
    }
  });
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
      timeout: 60000,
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

async function saveHistory(pg, sql, databaseName, status, durationMs, rowsCount, errorMessage) {
  const client = await pg.connect();
  try {
    await client.query(
      `INSERT INTO query_history (script, database_name, status, duration_ms, rows_count, error_message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [sql, databaseName, status, durationMs, rowsCount, errorMessage]
    );
  } finally {
    client.release();
  }
}

module.exports = routes;
