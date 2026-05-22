async function routes(fastify, options) {
  // GET /sync-jobs
  fastify.get('/', async (request, reply) => {
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(`
        SELECT sj.*, ds.name as data_source_name, ds.type as data_source_type
        FROM sync_jobs sj
        LEFT JOIN data_sources ds ON sj.data_source_id = ds.id
        ORDER BY sj.created_at DESC
      `);
      return result.rows;
    } finally {
      client.release();
    }
  });

  // GET /sync-jobs/:id
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const [jobResult, mappingResult] = await Promise.all([
        client.query(
          `SELECT sj.*, ds.name as data_source_name, ds.type as data_source_type
           FROM sync_jobs sj
           LEFT JOIN data_sources ds ON sj.data_source_id = ds.id
           WHERE sj.id = $1`,
          [id]
        ),
        client.query(
          'SELECT * FROM sync_job_mappings WHERE sync_job_id = $1 ORDER BY sort_order',
          [id]
        ),
      ]);
      if (jobResult.rows.length === 0) {
        return reply.code(404).send({ error: 'Sync job not found' });
      }
      return {
        ...jobResult.rows[0],
        mappings: mappingResult.rows,
      };
    } finally {
      client.release();
    }
  });

  // POST /sync-jobs
  fastify.post('/', async (request, reply) => {
    const {
      name,
      data_source_id,
      source_object,
      target_catalog = 'hive',
      target_schema,
      target_table,
      sync_mode = 'full',
      incremental_column,
      incremental_init_value,
      cron_expression,
      is_enabled = false,
      mappings = [],
    } = request.body || {};

    if (!name || !data_source_id || !source_object || !target_schema || !target_table) {
      return reply.code(400).send({ error: 'name, data_source_id, source_object, target_schema, target_table are required' });
    }

    const client = await fastify.pg.connect();
    try {
      await client.query('BEGIN');

      const jobResult = await client.query(
        `INSERT INTO sync_jobs (name, data_source_id, source_object, target_catalog, target_schema, target_table, sync_mode, incremental_column, incremental_init_value, cron_expression, is_enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
        [name, data_source_id, source_object, target_catalog, target_schema, target_table, sync_mode, incremental_column, incremental_init_value, cron_expression, is_enabled]
      );
      const job = jobResult.rows[0];

      if (Array.isArray(mappings) && mappings.length > 0) {
        const placeholders = [];
        const params = [];
        let idx = 2;
        for (const m of mappings) {
          placeholders.push(`($1, $${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5})`);
          params.push(m.source_column, m.target_column, m.target_type || 'VARCHAR', m.is_key || false, m.transform_expr || null, m.sort_order || 0);
          idx += 6;
        }
        await client.query(
          `INSERT INTO sync_job_mappings (sync_job_id, source_column, target_column, target_type, is_key, transform_expr, sort_order)
           VALUES ${placeholders.join(', ')}`,
          [job.id, ...params]
        );
      }

      await client.query('COMMIT');
      return job;
    } catch (err) {
      await client.query('ROLLBACK');
      if (err.code === '23505') {
        return reply.code(409).send({ error: 'Sync job name already exists' });
      }
      throw err;
    } finally {
      client.release();
    }
  });

  // PUT /sync-jobs/:id
  fastify.put('/:id', async (request, reply) => {
    const { id } = request.params;
    const {
      name,
      data_source_id,
      source_object,
      target_catalog,
      target_schema,
      target_table,
      sync_mode,
      incremental_column,
      incremental_init_value,
      cron_expression,
      is_enabled,
      mappings,
    } = request.body || {};

    const client = await fastify.pg.connect();
    try {
      await client.query('BEGIN');

      const jobResult = await client.query(
        `UPDATE sync_jobs SET
          name = COALESCE($1, name),
          data_source_id = COALESCE($2, data_source_id),
          source_object = COALESCE($3, source_object),
          target_catalog = COALESCE($4, target_catalog),
          target_schema = COALESCE($5, target_schema),
          target_table = COALESCE($6, target_table),
          sync_mode = COALESCE($7, sync_mode),
          incremental_column = COALESCE($8, incremental_column),
          incremental_init_value = COALESCE($9, incremental_init_value),
          cron_expression = COALESCE($10, cron_expression),
          is_enabled = COALESCE($11, is_enabled),
          updated_at = CURRENT_TIMESTAMP
         WHERE id = $12 RETURNING *`,
        [
          name, data_source_id, source_object, target_catalog, target_schema, target_table,
          sync_mode, incremental_column, incremental_init_value, cron_expression, is_enabled, id,
        ]
      );
      if (jobResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ error: 'Sync job not found' });
      }
      const job = jobResult.rows[0];

      if (Array.isArray(mappings)) {
        await client.query('DELETE FROM sync_job_mappings WHERE sync_job_id = $1', [id]);
        if (mappings.length > 0) {
          const placeholders = [];
          const params = [];
          let idx = 2;
          for (const m of mappings) {
            placeholders.push(`($1, $${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5})`);
            params.push(m.source_column, m.target_column, m.target_type || 'VARCHAR', m.is_key || false, m.transform_expr || null, m.sort_order || 0);
            idx += 6;
          }
          await client.query(
            `INSERT INTO sync_job_mappings (sync_job_id, source_column, target_column, target_type, is_key, transform_expr, sort_order)
             VALUES ${placeholders.join(', ')}`,
            [id, ...params]
          );
        }
      }

      await client.query('COMMIT');
      return job;
    } catch (err) {
      await client.query('ROLLBACK');
      if (err.code === '23505') {
        return reply.code(409).send({ error: 'Sync job name already exists' });
      }
      throw err;
    } finally {
      client.release();
    }
  });

  // DELETE /sync-jobs/:id
  fastify.delete('/:id', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('DELETE FROM sync_jobs WHERE id = $1 RETURNING id', [id]);
      if (result.rowCount === 0) {
        return reply.code(404).send({ error: 'Sync job not found' });
      }
      return { deleted: true };
    } finally {
      client.release();
    }
  });
}

module.exports = routes;
