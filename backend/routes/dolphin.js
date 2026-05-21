const axios = require('axios');

const DOLPHIN_HOST = process.env.DOLPHIN_HOST || 'localhost';
const DOLPHIN_PORT = process.env.DOLPHIN_PORT || 12345;
const DOLPHIN_BASE = `http://${DOLPHIN_HOST}:${DOLPHIN_PORT}/dolphinscheduler`;

const DOLPHIN_USER = process.env.DOLPHIN_USER || 'admin';
const DOLPHIN_PASSWORD = process.env.DOLPHIN_PASSWORD || 'dolphinscheduler123';

let cachedSession = null;
let sessionExpiry = 0;

async function getSessionId() {
  const now = Date.now();
  if (cachedSession && sessionExpiry > now) {
    return cachedSession;
  }

  const res = await axios.post(`${DOLPHIN_BASE}/login`, {
    userName: DOLPHIN_USER,
    userPassword: DOLPHIN_PASSWORD,
  }, {
    timeout: 10000,
  });

  // DolphinScheduler 3.x returns sessionId in data
  const sessionId = res.data?.data?.sessionId || res.data?.data;
  if (!sessionId) {
    throw new Error('DolphinScheduler login failed: no sessionId');
  }

  cachedSession = sessionId;
  sessionExpiry = now + 30 * 60 * 1000; // cache 30 min
  return cachedSession;
}

async function dolphinRequest(method, url, config = {}) {
  const sessionId = await getSessionId();
  return axios({
    method,
    url: `${DOLPHIN_BASE}${url}`,
    timeout: 30000,
    headers: {
      sessionId,
      ...(config.headers || {}),
    },
    ...config,
  });
}

async function routes(fastify, options) {

  // List projects
  fastify.get('/projects', async (request, reply) => {
    try {
      const response = await dolphinRequest('get', '/projects');
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // List process definitions
  fastify.get('/process-definitions', async (request, reply) => {
    const { projectCode } = request.query;
    if (!projectCode) {
      return reply.code(400).send({ error: 'projectCode is required' });
    }
    try {
      const response = await dolphinRequest('get', `/projects/${projectCode}/process-definition`);
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // List process instances
  fastify.get('/process-instances', async (request, reply) => {
    const { projectCode, pageNo = 1, pageSize = 20 } = request.query;
    if (!projectCode) {
      return reply.code(400).send({ error: 'projectCode is required' });
    }
    try {
      const response = await dolphinRequest('get', `/projects/${projectCode}/process-instances`, {
        params: { pageNo, pageSize },
      });
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get process instance detail
  fastify.get('/process-instances/:projectCode/:id', async (request, reply) => {
    const { projectCode, id } = request.params;
    try {
      const response = await dolphinRequest('get', `/projects/${projectCode}/process-instances/${id}`);
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // List task instances
  fastify.get('/task-instances', async (request, reply) => {
    const { projectCode, processInstanceId, pageNo = 1, pageSize = 20 } = request.query;
    if (!projectCode) {
      return reply.code(400).send({ error: 'projectCode is required' });
    }
    try {
      const response = await dolphinRequest('get', `/projects/${projectCode}/task-instances`, {
        params: { processInstanceId, pageNo, pageSize },
      });
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Get task log
  fastify.get('/task-instances/:projectCode/:id/log', async (request, reply) => {
    const { projectCode, id } = request.params;
    try {
      const response = await dolphinRequest('get', `/projects/${projectCode}/task-instances/${id}/log`);
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Start a process instance
  fastify.post('/process-instances/:projectCode/:code/start', async (request, reply) => {
    const { projectCode, code } = request.params;
    try {
      const response = await dolphinRequest('post', `/projects/${projectCode}/executors/start-process-instance`, {
        data: {
          processDefinitionCode: code,
          ...request.body,
        },
      });
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });
}

module.exports = routes;