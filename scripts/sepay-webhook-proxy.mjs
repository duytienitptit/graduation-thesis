import http from 'node:http';
import { writeFile } from 'node:fs/promises';
import { createHmac, timingSafeEqual } from 'node:crypto';

// This local gateway exposes exactly one signed callback, never the rest of the API.
const endpoint = '/deposits/sepay/webhook';
const secret = process.env.SEPAY_WEBHOOK_SECRET ?? '';
if (secret.length < 16)
  throw new Error('Configure SEPAY_WEBHOOK_SECRET before starting the webhook gateway.');
const apiPort = Number(process.env.API_PORT ?? 4000);
const port = Number(process.env.SEPAY_PROXY_PORT ?? 4050);
const server = http.createServer((req, res) => {
  const reject = (status, message) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ error: message }));
  };
  if (req.method !== 'POST' || req.url !== endpoint) {
    reject(404, 'Not found');
    req.resume();
    return;
  }
  if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
    reject(415, 'JSON required');
    req.resume();
    return;
  }
  const timestamp = req.headers['x-sepay-timestamp'];
  const signature = req.headers['x-sepay-signature'];
  if (
    typeof timestamp !== 'string' ||
    typeof signature !== 'string' ||
    !/^\d{10}$/.test(timestamp) ||
    !/^sha256=[a-f0-9]{64}$/i.test(signature) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300
  ) {
    reject(403, 'Invalid signature');
    req.resume();
    return;
  }
  const chunks = [];
  let length = 0;
  let rejected = false;
  req.on('data', (chunk) => {
    if (rejected) return;
    length += chunk.length;
    if (length > 131072) {
      rejected = true;
      reject(413, 'Payload too large');
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (rejected) return;
    const body = Buffer.concat(chunks);
    const expected = createHmac('sha256', secret)
      .update(timestamp)
      .update('.')
      .update(body)
      .digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) {
      reject(403, 'Invalid signature');
      return;
    }
    const upstream = http.request(
      {
        host: '127.0.0.1',
        port: apiPort,
        path: endpoint,
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': body.length,
          'x-sepay-timestamp': timestamp,
          'x-sepay-signature': signature,
        },
        timeout: 15000,
      },
      (response) => {
        res.writeHead(response.statusCode ?? 502, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        });
        const errors = [];
        if (process.env.SEPAY_PROXY_DIAGNOSTICS && response.statusCode >= 400) {
          response.on('data', (chunk) => {
            if (errors.reduce((sum, part) => sum + part.length, 0) < 32768) errors.push(chunk);
          });
          response.on('end', () => {
            let fields = {};
            try {
              fields = Object.fromEntries(
                Object.entries(JSON.parse(body)).map(([key, value]) => [
                  key,
                  value === null ? 'null' : typeof value,
                ]),
              );
            } catch {}
            // Only schema metadata and error messages: never log bank numbers, transfer content or signatures.
            void writeFile(
              process.env.SEPAY_PROXY_DIAGNOSTICS,
              JSON.stringify({
                status: response.statusCode,
                fields,
                error: Buffer.concat(errors).toString(),
              }),
              { mode: 0o600 },
            ).catch(() => {});
          });
        }
        response.pipe(res);
        response.on('error', () => res.destroy());
      },
    );
    upstream.on('timeout', () => upstream.destroy(new Error('Timeout')));
    upstream.on('error', () => {
      if (!res.headersSent) reject(502, 'API unavailable');
      else res.destroy();
    });
    upstream.end(body);
  });
  req.on('error', () => {
    if (!res.headersSent) reject(400, 'Invalid request');
  });
});
server.requestTimeout = 20000;
server.headersTimeout = 10000;
server.listen(port, '127.0.0.1', () =>
  console.log(`Signed SePay callback gateway listening on 127.0.0.1:${port}`),
);
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => server.close(() => process.exit(0)));
