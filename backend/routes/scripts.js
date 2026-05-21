async function routes(fastify, options) {
  // List scripts
  fastify.get('/', async (request) => {
    const { folder = '/', isFavorite } = request.query;
    const client = await fastify.pg.connect();
    try {
      let query = 'SELECT * FROM scripts WHERE folder = $1';
      const params = [folder];
      if (isFavorite !== undefined) {
        query += ' AND is_favorite = $2';
        params.push(isFavorite === 'true');
      }
      query += ' ORDER BY updated_at DESC';
      const result = await client.query(query, params);
      return result.rows;
    } finally {
      client.release();
    }
  });

  // Get script detail
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('SELECT * FROM scripts WHERE id = $1', [id]);
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Script not found' });
      }
      return result.rows[0];
    } finally {
      client.release();
    }
  });

  // Create script
  fastify.post('/', async (request, reply) => {
    const { name, content, databaseName, folder = '/' } = request.body;
    if (!name) {
      return reply.code(400).send({ error: 'name is required' });
    }
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        `INSERT INTO scripts (name, content, database_name, folder)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [name, content, databaseName, folder]
      );
      return reply.code(201).send(result.rows[0]);
    } finally {
      client.release();
    }
  });

  // Update script
  fastify.put('/:id', async (request, reply) => {
    const { id } = request.params;
    const { name, content, databaseName, folder, isFavorite } = request.body;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        `UPDATE scripts
         SET name = COALESCE($1, name),
             content = COALESCE($2, content),
             database_name = COALESCE($3, database_name),
             folder = COALESCE($4, folder),
             is_favorite = COALESCE($5, is_favorite),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $6 RETURNING *`,
        [name, content, databaseName, folder, isFavorite, id]
      );
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Script not found' });
      }
      return result.rows[0];
    } finally {
      client.release();
    }
  });

  // Delete script
  fastify.delete('/:id', async (request, reply) => {
    const { id } = request.params;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('DELETE FROM scripts WHERE id = $1 RETURNING *', [id]);
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Script not found' });
      }
      return { message: 'Deleted' };
    } finally {
      client.release();
    }
  });
}

module.exports = routes;
