const axios = require('axios');
const path = require('path');

const HDFS_NAMENODE_HOST = process.env.HDFS_NAMENODE_HOST || 'localhost';
const HDFS_WEBHDFS_PORT = process.env.HDFS_WEBHDFS_PORT || 9870;
const WEBHDFS_BASE = `http://${HDFS_NAMENODE_HOST}:${HDFS_WEBHDFS_PORT}/webhdfs/v1`;

// 路径遍历防护
function validateHdfsPath(inputPath) {
  if (!inputPath || typeof inputPath !== 'string') {
    return { valid: false, error: 'path is required' };
  }
  // 必须以 / 开头
  if (!inputPath.startsWith('/')) {
    return { valid: false, error: 'path must start with /' };
  }
  // 禁止 .. 和 ~
  if (inputPath.includes('..') || inputPath.includes('~')) {
    return { valid: false, error: 'path contains invalid characters' };
  }
  // 规范化后再次校验
  const normalized = path.normalize(inputPath);
  if (normalized.includes('..') || !normalized.startsWith('/')) {
    return { valid: false, error: 'path contains invalid traversal' };
  }
  return { valid: true, normalized };
}

// 文件名校验（上传用）
const FILENAME_RE = /^[a-zA-Z0-9_.\-]+$/;
function validateFilename(filename) {
  if (!filename || typeof filename !== 'string') {
    return { valid: false, error: 'filename is required' };
  }
  if (!FILENAME_RE.test(filename)) {
    return { valid: false, error: 'filename contains invalid characters' };
  }
  return { valid: true };
}

async function routes(fastify, options) {
  // List directory
  fastify.get('/list', async (request, reply) => {
    const { path = '/' } = request.query;
    const check = validateHdfsPath(path);
    if (!check.valid) return reply.code(400).send({ error: check.error });

    try {
      const response = await axios.get(`${WEBHDFS_BASE}${path}`, {
        params: { op: 'LISTSTATUS', 'user.name': 'root' },
        timeout: 10000,
      });
      const statuses = response.data.FileStatuses?.FileStatus || [];
      return statuses.map(s => ({
        path: `${path.replace(/\/$/, '')}/${s.pathSuffix}`,
        name: s.pathSuffix,
        type: s.type,
        size: s.length,
        modificationTime: s.modificationTime,
        permission: s.permission,
      }));
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Read file content
  fastify.get('/file', async (request, reply) => {
    const { path } = request.query;
    const check = validateHdfsPath(path);
    if (!check.valid) return reply.code(400).send({ error: check.error });

    try {
      const response = await axios.get(`${WEBHDFS_BASE}${path}`, {
        params: { op: 'OPEN', 'user.name': 'root' },
        timeout: 10000,
        responseType: 'text',
        maxRedirects: 5,
      });
      return { content: response.data };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Create directory
  fastify.post('/mkdir', async (request, reply) => {
    const { path } = request.body;
    const check = validateHdfsPath(path);
    if (!check.valid) return reply.code(400).send({ error: check.error });

    try {
      const response = await axios.put(`${WEBHDFS_BASE}${path}`, null, {
        params: { op: 'MKDIRS', 'user.name': 'root' },
        timeout: 10000,
      });
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Delete file/directory
  fastify.delete('/delete', async (request, reply) => {
    const { path } = request.query;
    const check = validateHdfsPath(path);
    if (!check.valid) return reply.code(400).send({ error: check.error });

    try {
      const response = await axios.delete(`${WEBHDFS_BASE}${path}`, {
        params: { op: 'DELETE', recursive: true, 'user.name': 'root' },
        timeout: 10000,
      });
      return response.data;
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });

  // Upload file
  fastify.post('/upload', async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.code(400).send({ error: 'file is required' });
    }
    const { path: dirPath = '/' } = request.query;
    const dirCheck = validateHdfsPath(dirPath);
    if (!dirCheck.valid) return reply.code(400).send({ error: dirCheck.error });

    const filename = data.filename;
    const fnCheck = validateFilename(filename);
    if (!fnCheck.valid) return reply.code(400).send({ error: fnCheck.error });

    const targetPath = `${dirCheck.normalized.replace(/\/$/, '')}/${filename}`;

    try {
      // Step 1: Get redirect URL
      const initResponse = await axios.put(`${WEBHDFS_BASE}${targetPath}`, null, {
        params: { op: 'CREATE', overwrite: true, 'user.name': 'root' },
        timeout: 10000,
        maxRedirects: 0,
        validateStatus: status => status === 307 || status === 200,
      });

      const uploadUrl = initResponse.headers.location;
      if (!uploadUrl) {
        return reply.code(500).send({ error: 'Failed to get upload URL' });
      }

      // Step 2: Upload data
      const buffer = await data.toBuffer();
      await axios.put(uploadUrl, buffer, {
        headers: { 'Content-Type': 'application/octet-stream' },
        timeout: 60000,
      });

      return { path: targetPath, filename };
    } catch (err) {
      return reply.code(500).send({ error: err.message });
    }
  });
}

module.exports = routes;
