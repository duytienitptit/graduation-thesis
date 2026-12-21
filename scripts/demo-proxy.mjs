import http from 'node:http';
import net from 'node:net';

// One address for the demo deploy (scripts/demo.sh), so the public tunnel needs only one port:
//   /api/...        the API, without the /api prefix
//   /socket.io/...  the API's live updates (WebSocket)
//   /<bucket>/...   storage, for the signed links the API hands out (read and upload only)
//   anything else   the web app
const port = Number(process.env.DEMO_PROXY_PORT ?? 8300);
const apiPort = Number(process.env.API_PORT ?? 4000);
const webPort = Number(process.env.DEMO_WEB_PORT ?? 3000);
const storagePort = Number(new URL(process.env.S3_ENDPOINT ?? 'http://localhost:9000').port || 80);
const bucket = process.env.S3_BUCKET ?? 'shirt-files';

function route(req) {
  const url = req.url ?? '/';
  if (url === '/api' || url.startsWith('/api/') || url.startsWith('/api?')) {
    return { port: apiPort, path: url.slice(4) || '/' };
  }
  if (url.startsWith('/socket.io/')) return { port: apiPort, path: url };
  if (url.startsWith(`/${bucket}/`)) {
    // Only signed reads and uploads; the bucket list and MinIO's own pages stay private.
    if (!['GET', 'HEAD', 'PUT'].includes(req.method ?? '') || !url.includes('X-Amz-Signature=')) {
      return null;
    }
    return { port: storagePort, path: url };
  }
  return { port: webPort, path: url };
}

function forwardedHeaders(req) {
  // The Host header stays as the visitor sent it: the storage links are signed for that name.
  return {
    ...req.headers,
    'x-forwarded-for': req.socket.remoteAddress ?? '',
    'x-forwarded-proto': req.headers['x-forwarded-proto'] ?? 'https',
  };
}

const server = http.createServer((req, res) => {
  const target = route(req);
  if (!target) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
    req.resume();
    return;
  }
  const upstream = http.request(
    {
      host: '127.0.0.1',
      port: target.port,
      method: req.method,
      path: target.path,
      headers: forwardedHeaders(req),
    },
    (reply) => {
      res.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('Service unavailable');
  });
  req.pipe(upstream);
});

// WebSocket upgrades for live updates: pass the raw connection through to the API.
server.on('upgrade', (req, socket, head) => {
  const target = route(req);
  if (!target || target.port !== apiPort) {
    socket.destroy();
    return;
  }
  const upstream = net.connect(target.port, '127.0.0.1', () => {
    const lines = [`${req.method} ${target.path} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
    }
    upstream.write(lines.join('\r\n') + '\r\n\r\n');
    if (head?.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Demo proxy on http://127.0.0.1:${port} (web ${webPort}, API ${apiPort})`);
});
