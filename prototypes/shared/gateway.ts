// Public front door for the login server. Passes everything through except app registration (CR-14).
import { createServer, request } from 'node:http';
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url!, 'http://x').pathname).replace(/\/+/g, '/').toLowerCase();
  if (path.startsWith('/oauth2/registration')) { res.writeHead(403, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end('{"error":"access_denied"}'); }
  const up = request({ host: '127.0.0.1', port: 8082, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode!, r.headers); r.pipe(res); });
  up.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(8080, '127.0.0.1');
