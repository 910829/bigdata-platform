async function routes(fastify, options) {
  // Get settings
  fastify.get('/', async (request, reply) => {
    const client = await fastify.pg.connect();
    try {
      const result = await client.query('SELECT * FROM user_settings ORDER BY id LIMIT 1');
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Settings not found' });
      }
      return result.rows[0];
    } finally {
      client.release();
    }
  });

  // Update settings
  fastify.put('/', async (request, reply) => {
    const { theme, defaultDatabase } = request.body;
    const client = await fastify.pg.connect();
    try {
      const result = await client.query(
        `UPDATE user_settings
         SET theme = COALESCE($1, theme),
             default_database = COALESCE($2, default_database),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = (SELECT id FROM user_settings ORDER BY id LIMIT 1)
         RETURNING *`,
        [theme, defaultDatabase]
      );
      if (result.rows.length === 0) {
        return reply.code(404).send({ error: 'Settings not found' });
      }
      return result.rows[0];
    } finally {
      client.release();
    }
  });
}

module.exports = routes;
