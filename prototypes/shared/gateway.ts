// Public front doors. 8080: login server, without app registration (CR-14).
// 8009: message server, with a limit on opening QR linking sessions from one address (PT-02).
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
const pass = (port: number, req: IncomingMessage, res: ServerResponse) => {
  const up = request({ host: '127.0.0.1', port, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode!, r.headers); r.pipe(res); });
  up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(up);
};
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname).replace(/\/+/g, '/').toLowerCase();
  if (path.startsWith('/oauth2/registration')) { res.writeHead(403, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end('{"error":"access_denied"}'); }
  pass(8082, req, res);
}).listen(8080, '127.0.0.1');

const PER_MINUTE = 10, opened = new Map<string, number[]>();
createServer((req, res) => {
  if (req.method === 'POST' && /\/rendezvous\/*(\?|$)/.test(decodeURIComponent(req.url!))) {
    const from = req.socket.remoteAddress!, recent = (opened.get(from) ?? []).filter((t) => t > Date.now() - 60_000);
    if (recent.length >= PER_MINUTE) { res.writeHead(429, { 'access-control-allow-origin': '*' }); return res.end(); }
    opened.set(from, [...recent, Date.now()]);
  }
  pass(8008, req, res);
}).listen(8009, '127.0.0.1');
