// سيرفر اختياري: MORATTAB_KEY=كلمة-سر node server.js
const http = require('http'), fs = require('fs');
const KEY = process.env.MORATTAB_KEY;
if (!KEY) throw Error('MORATTAB_KEY is required');
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, PUT');
  const end = (code, body) => { res.statusCode = code; res.end(body); };
  if (req.method === 'OPTIONS') return end(204);
  if (req.headers.authorization !== 'Bearer ' + KEY) return end(401);
  if (req.method === 'GET') return fs.readFile('data.json', (e, d) => e ? end(404) : end(200, d));
  if (req.method !== 'PUT') return end(405);
  const chunks = []; let size = 0;
  req.on('data', c => { size += c.length; if (size > 5e6) req.destroy(); else chunks.push(c); });
  req.on('end', () => fs.writeFile('data.tmp', Buffer.concat(chunks), e => e ? end(500) : fs.rename('data.tmp', 'data.json', x => end(x ? 500 : 200))));
}).listen(process.env.PORT || 3000);
