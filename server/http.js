import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { log } from './log.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}

/** The app's one error shape: `{"error": "<message for the user>"}`. */
export function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

/** Reads a JSON object body of at most `limit` bytes. */
export async function readJsonBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      throw new HttpError(413, `The request is larger than ${Math.round(limit / 1024 / 1024)} MB.`);
    }
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'The request body is not valid JSON.');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'The request body must be a JSON object.');
  return body;
}

/** True when the request is addressed to this app (SPEC-001 BR-SHELL-4). */
export function isOwnRequest(req, port) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(req.headers.host)) return false;
  const origin = req.headers.origin;
  return origin === undefined || hosts.some((h) => origin === `http://${h}`);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/** Serves a file from `dir`; `/` is `index.html`. Returns false if there is no such file. */
export async function serveStatic(dir, pathname, res) {
  let rel;
  try {
    rel = normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
  } catch {
    return false;
  }
  const file = join(dir, rel);
  if (!file.startsWith(dir + sep)) return false;
  let info;
  try {
    info = await stat(file);
  } catch {
    return false;
  }
  if (!info.isFile()) return false;
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': info.size });
  createReadStream(file).pipe(res);
  return true;
}

/**
 * A small router: `route(method, path, handler)`; handlers get (req, res, url).
 * Every /api/ request passes the origin check first. HttpErrors become the error shape.
 */
export function createRouter({ staticDir, getPort }) {
  const routes = new Map();
  const route = (method, path, handler) => routes.set(`${method} ${path}`, handler);

  async function handle(req, res) {
    let url;
    try {
      try {
        url = new URL(req.url, 'http://localhost');
      } catch {
        throw new HttpError(400, 'Bad request.');
      }
      if (url.pathname.startsWith('/api/')) {
        if (!isOwnRequest(req, getPort())) {
          log('warn', 'request_refused', { method: req.method, path: url.pathname, host: req.headers.host, origin: req.headers.origin });
          return sendError(res, 403, 'This request did not come from Animation Studio.');
        }
        const handler = routes.get(`${req.method} ${url.pathname}`);
        if (!handler) return sendError(res, 404, 'Not found.');
        return await handler(req, res, url);
      }
      if (req.method === 'GET' && (await serveStatic(staticDir, url.pathname, res))) return;
      sendError(res, 404, 'Not found.');
    } catch (err) {
      if (err instanceof HttpError) {
        if (!res.headersSent) sendError(res, err.status, err.message);
        return;
      }
      log('error', 'request_failed', { method: req.method, path: url?.pathname ?? req.url, message: String(err?.message ?? err).slice(0, 300) });
      if (!res.headersSent) sendError(res, 500, 'Something went wrong in the app. Please try again.');
      else res.destroy();
    }
  }

  return { route, handle };
}
