const axios = require('axios');
const xlsx = require('xlsx');
const { parse } = require('csv-parse/sync');

const PRESTO_HOST = process.env.PRESTO_HOST || 'localhost';
const PRESTO_PORT = process.env.PRESTO_PORT || 8080;
const PRESTO_URL = `http://${PRESTO_HOST}:${PRESTO_PORT}/v1/statement`;

// 表名校验：允许字母、数字、下划线
const TABLE_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

// 推断列类型（基于第一行有值的数据）
function inferType(values) {
  let hasFloat = false;
  let hasInt = true;
  let hasBool = true;
  let hasTimestamp = true;

  for (const v of values) {
    if (v === null || v === undefined || String(v).trim() === '') continue;
    const s = String(v).trim();

    if (hasBool && !['true', 'false', '0', '1', 'yes', 'no'].includes(s.toLowerCase())) {
      hasBool = false;
    }
    if (hasInt && !/^-?\d+$/.test(s)) {
      hasInt = false;
    }
    if (!hasInt && hasFloat && !/^-?\d+(\.\d+)?$/.test(s)) {
      hasFloat = false;
    }
    if (hasTimestamp && isNaN(Date.parse(s))) {
      hasTimestamp = false;
    }
  }

  if (hasBool) return 'BOOLEAN';
  if (hasInt) return 'BIGINT';
  if (hasFloat) return 'DOUBLE PRECISION';
  if (hasTimestamp) return 'TIMESTAMP';
  return 'TEXT';
}

// 将推断类型映射为 Hive/Presto 可用类型
function mapToHiveType(type) {
  switch (type) {
    case 'BOOLEAN': return 'BOOLEAN';
    case 'BIGINT': return 'BIGINT';
    case 'DOUBLE PRECISION': return 'DOUBLE';
    case 'TIMESTAMP': return 'TIMESTAMP';
    case 'TEXT': return 'VARCHAR';
    default: return 'VARCHAR';
  }
}

// 清理列名：只保留字母、数字、下划线、中文，去除首尾空格
function sanitizeColumnName(name) {
  return String(name)
    .trim()
    .replace(/[^a-zA-Z0-9_一-龥]/g, '_')
    .replace(/^(\d)/, '_$1');
}

function deduplicateColumns(headers) {
  const seen = new Map();
  return headers.map((h) => {
    let col = sanitizeColumnName(h);
    if (!col) col = 'column';
    let count = seen.get(col) || 0;
    seen.set(col, count + 1);
    if (count > 0) col = `${col}_${count}`;
    return col;
  });
}

async function parseUploadFile(data, hasHeader = true) {
  const filename = data.filename || '';
  const ext = filename.split('.').pop().toLowerCase();
  const buffer = await data.toBuffer();

  let headers = [];
  let rows = [];

  try {
    if (ext === 'csv') {
      if (hasHeader) {
        const records = parse(buffer, { columns: true, skip_empty_lines: true, trim: true });
        if (records.length === 0) {
          throw new Error('CSV file is empty or has no data rows');
        }
        headers = Object.keys(records[0]);
        rows = records.map((r) => headers.map((h) => r[h] ?? null));
      } else {
        const records = parse(buffer, { columns: false, skip_empty_lines: true, trim: true });
        if (records.length === 0) {
          throw new Error('CSV file is empty or has no data rows');
        }
        const colCount = records[0].length;
        headers = Array.from({ length: colCount }, (_, i) => `column_${i}`);
        rows = records;
      }
    } else if (ext === 'xlsx' || ext === 'xls') {
      const workbook = xlsx.read(buffer, { type: 'buffer' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const json = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: null });
      if (json.length < (hasHeader ? 2 : 1)) {
        throw new Error('Excel file is empty or has no data rows');
      }
      if (hasHeader) {
        headers = json[0].map((h) => (h === null || h === undefined ? '' : String(h)));
        rows = json.slice(1).map((r) => headers.map((_, idx) => (r[idx] === undefined ? null : r[idx])));
      } else {
        const colCount = json[0].length;
        headers = Array.from({ length: colCount }, (_, i) => `column_${i}`);
        rows = json;
      }
    } else {
      throw new Error('Unsupported file format. Use .csv or .xlsx');
    }
  } catch (err) {
    throw new Error('Failed to parse file: ' + err.message);
  }

  if (headers.length === 0) {
    throw new Error('No columns found in file');
  }

  const columns = deduplicateColumns(headers);
  return { columns, rows };
}

async function executePrestoQuery(sql, catalog = 'hive', schema = 'default') {
  const response = await axios.post(PRESTO_URL, sql, {
    headers: {
      'X-Presto-Catalog': catalog,
      'X-Presto-Schema': schema,
      'X-Presto-User': 'bigdata',
      'Content-Type': 'text/plain',
    },
    timeout: 60000,
  });

  let data = response.data;
  const rows = [];
  let columns = data.columns ? data.columns.map((c) => c.name) : [];

  while (data.nextUri) {
    if (data.data) {
      rows.push(...data.data);
    }
    if (data.columns) {
      columns = data.columns.map((c) => c.name);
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
    columns = data.columns.map((c) => c.name);
  }
  if (data.error) {
    throw new Error(data.error.message || 'Query failed');
  }

  return { columns, data: rows };
}

async function routes(fastify, options) {
  // GET /upload/schemas — 返回 Hive schema 列表
  fastify.get('/schemas', async (request, reply) => {
    const { catalog = 'hive' } = request.query;
    try {
      const result = await executePrestoQuery(`SHOW SCHEMAS FROM "${catalog}"`, catalog, 'information_schema');
      return result.data.map((r) => r[0]).filter((s) => s !== 'information_schema');
    } catch (err) {
      fastify.log.error(err);
      return reply.code(500).send({ error: err.message });
    }
  });

  // GET /upload/tables — 返回指定 schema 的表列表
  fastify.get('/tables', async (request, reply) => {
    const { catalog = 'hive', schema = 'default' } = request.query;
    try {
      const result = await executePrestoQuery(`SHOW TABLES FROM "${catalog}"."${schema}"`, catalog, schema);
      return result.data.map((r) => r[0]);
    } catch (err) {
      fastify.log.error(err);
      return reply.code(500).send({ error: err.message });
    }
  });

  // POST /upload/columns — 返回指定表的列信息
  fastify.post('/columns', async (request, reply) => {
    const { catalog = 'hive', schema, table } = request.body || {};
    if (!schema || !table) {
      return reply.code(400).send({ error: 'schema and table are required' });
    }
    try {
      const result = await executePrestoQuery(`DESCRIBE "${catalog}"."${schema}".${table}`, catalog, schema);
      return result.data.map((r) => ({ name: r[0], type: r[1] }));
    } catch (err) {
      fastify.log.error(err);
      return reply.code(500).send({ error: err.message });
    }
  });

  // 从 multipart 请求中提取所有字段（兼容 request.body 和 data.fields）
  function extractMultipartBody(req, data) {
    const body = { ...(req.body || {}) };
    if (data && data.fields) {
      for (const [key, field] of Object.entries(data.fields)) {
        if (body[key] === undefined) {
          body[key] = field.value;
        }
      }
    }
    return body;
  }

  // POST /upload/preview — 解析文件返回预览数据
  fastify.post('/preview', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: 'No file uploaded' });
    }

    const body = extractMultipartBody(request, data);
    const { hasHeader = 'true' } = body;
    const headerFlag = hasHeader === 'true' || hasHeader === true;

    try {
      const { columns, rows } = await parseUploadFile(data, headerFlag);
      const colTypes = columns.map((col, idx) => {
        const sampleValues = rows.slice(0, 100).map((r) => r[idx]);
        return { name: col, type: inferType(sampleValues) };
      });
      return {
        columns: colTypes,
        rows: rows.slice(0, 5),
        totalRows: rows.length,
      };
    } catch (err) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // POST /upload
  fastify.post('/', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: 'No file uploaded' });
    }

    const body = extractMultipartBody(request, data);
    const {
      catalog = 'hive',
      schema,
      table,
      mode = 'create',
      hasHeader = 'true',
      writeMode = 'append',
      columnMapping: mappingJson = '[]',
      partitions: partitionsJson = '[]',
    } = body;

    const targetTable = table?.trim();
    const headerFlag = hasHeader === 'true' || hasHeader === true;

    if (!schema) {
      return reply.code(400).send({ error: 'Schema is required' });
    }
    if (!targetTable || !TABLE_NAME_RE.test(targetTable)) {
      return reply.code(400).send({ error: 'Invalid table name. Use letters, digits, underscores only.' });
    }

    let columnMapping;
    let partitions;
    try {
      columnMapping = JSON.parse(mappingJson);
      partitions = JSON.parse(partitionsJson);
    } catch (err) {
      return reply.code(400).send({ error: 'Invalid columnMapping or partitions JSON' });
    }

    if (!Array.isArray(columnMapping) || columnMapping.length === 0) {
      return reply.code(400).send({ error: 'columnMapping is required' });
    }

    try {
      const { columns: fileColumns, rows } = await parseUploadFile(data, headerFlag);

      // 建立文件列名 -> 索引映射
      const fileColIndex = {};
      fileColumns.forEach((c, i) => {
        fileColIndex[c] = i;
      });

      // 根据 columnMapping 重组数据行
      const mappedRows = rows.map((row) => {
        const newRow = columnMapping.map((m) => {
          const idx = fileColIndex[m.source];
          if (idx === undefined) {
            throw new Error(`Source column "${m.source}" not found in file`);
          }
          return row[idx];
        });
        // 追加分区字段值
        partitions.forEach((p) => newRow.push(p.value));
        return newRow;
      });

      const targetCols = columnMapping.map((m) => m.target);
      const partitionCols = partitions.map((p) => p.name);
      const allCols = [...targetCols, ...partitionCols];

      // 检查表是否存在
      let tableExists = false;
      let existingCols = [];
      try {
        const tablesResult = await executePrestoQuery(`SHOW TABLES FROM "${catalog}"."${schema}"`, catalog, schema);
        tableExists = tablesResult.data.some((r) => r[0] === targetTable);
      } catch (err) {
        fastify.log.warn(`Failed to check table existence: ${err.message}`);
      }

      // 覆盖导入：先 DROP
      if (writeMode === 'overwrite' && tableExists) {
        try {
          await executePrestoQuery(`DROP TABLE IF EXISTS "${catalog}"."${schema}".${targetTable}`, catalog, schema);
          tableExists = false;
        } catch (err) {
          fastify.log.warn(`Drop table failed: ${err.message}`);
        }
      }

      if (mode === 'create') {
        if (tableExists) {
          return reply.code(400).send({ error: `Table ${targetTable} already exists` });
        }
        // 建表
        const colDefs = columnMapping.map((m) => `"${m.target}" ${mapToHiveType(m.type)}`).join(', ');
        let createSql;
        if (partitions.length > 0) {
          const partitionDefs = partitions.map((p) => `"${p.name}" VARCHAR`).join(', ');
          const partitionNames = partitions.map((p) => `'${p.name}'`).join(', ');
          createSql = `CREATE TABLE "${catalog}"."${schema}".${targetTable} (${colDefs}, ${partitionDefs}) WITH (partitioned_by = ARRAY[${partitionNames}])`;
        } else {
          createSql = `CREATE TABLE "${catalog}"."${schema}".${targetTable} (${colDefs})`;
        }
        await executePrestoQuery(createSql, catalog, schema);
      } else {
        // existing 模式
        if (!tableExists) {
          return reply.code(404).send({ error: `Table ${targetTable} does not exist` });
        }
        // 获取现有列
        const descResult = await executePrestoQuery(`DESCRIBE "${catalog}"."${schema}".${targetTable}`, catalog, schema);
        existingCols = descResult.data.map((r) => r[0]);

        // 如果覆盖导入导致表被删除，用 DESCRIBE 结果重建
        if (writeMode === 'overwrite') {
          const colDefs = descResult.data.map((r) => `"${r[0]}" ${r[1]}`).join(', ');
          let createSql;
          if (partitions.length > 0) {
            const partitionNames = partitions.map((p) => `'${p.name}'`).join(', ');
            createSql = `CREATE TABLE "${catalog}"."${schema}".${targetTable} (${colDefs}) WITH (partitioned_by = ARRAY[${partitionNames}])`;
          } else {
            createSql = `CREATE TABLE "${catalog}"."${schema}".${targetTable} (${colDefs})`;
          }
          await executePrestoQuery(createSql, catalog, schema);
        } else {
          // 追加模式：校验所有目标列和分区列都在现有表中
          for (const c of allCols) {
            if (!existingCols.includes(c)) {
              return reply.code(400).send({ error: `Column "${c}" not found in existing table ${targetTable}` });
            }
          }
        }
      }

      // 分批执行 INSERT VALUES
      const BATCH_SIZE = 200;
      let inserted = 0;
      const colList = allCols.map((c) => `"${c}"`).join(', ');

      for (let i = 0; i < mappedRows.length; i += BATCH_SIZE) {
        const batch = mappedRows.slice(i, i + BATCH_SIZE);
        const valuesSql = batch
          .map((row) => {
            const vals = row.map((v) => {
              if (v === null || v === undefined) return 'NULL';
              const s = String(v).trim();
              if (s === '') return 'NULL';
              return "'" + s.replace(/'/g, "''") + "'";
            });
            return '(' + vals.join(', ') + ')';
          })
          .join(', ');

        const insertSql = `INSERT INTO "${catalog}"."${schema}".${targetTable} (${colList}) VALUES ${valuesSql}`;
        await executePrestoQuery(insertSql, catalog, schema);
        inserted += batch.length;
      }

      return {
        table: `${schema}.${targetTable}`,
        columns: allCols,
        rowsInserted: inserted,
        message: `${writeMode === 'overwrite' ? 'Overwritten' : 'Inserted'} ${inserted} rows into ${schema}.${targetTable}`,
      };
    } catch (err) {
      fastify.log.error(err);
      const msg = err.response?.data?.error?.message || err.message;
      return reply.code(500).send({ error: msg });
    }
  });
}

module.exports = routes;
