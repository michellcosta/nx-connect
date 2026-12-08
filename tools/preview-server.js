/* Servidor local do preview do Beta (so para teste no navegador; nao vai no IPK).
 * Serve .preview-beta/ e faz o papel do /api/proxy do app publicado: busca o stream
 * real, libera CORS e, em playlists .m3u8, reescreve os enderecos para passarem
 * pelo proxy tambem.   node tools/preview-server.js [porta]
 */
var http = require('http');
var fs = require('fs');
var path = require('path');
var Readable = require('stream').Readable;

var RAIZ = path.join(__dirname, '..', '.preview-beta');
var PORTA = parseInt(process.argv[2] || '8772', 10);
var MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.mp4': 'video/mp4', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', '*');
}

function viaProxy(abs, extra) {
  return '/api/proxy?url=' + encodeURIComponent(abs) + (extra || '');
}

function reescreverM3u8(texto, base, extra) {
  return texto.split(/\r?\n/).map(function (l) {
    var t = l.trim();
    if (!t) return l;
    if (t.charAt(0) === '#') {
      return l.replace(/URI="([^"]+)"/g, function (m, u) {
        try { return 'URI="' + viaProxy(new URL(u, base).href, extra) + '"'; } catch (e) { return m; }
      });
    }
    try { return viaProxy(new URL(t, base).href, extra); } catch (e) { return l; }
  }).join('\n');
}

async function proxy(req, res, q) {
  var alvo = q.searchParams.get('url');
  if (!alvo || !/^https?:\/\//i.test(alvo)) { res.writeHead(400); return res.end('url invalida'); }
  var h = { 'User-Agent': q.searchParams.get('ua') || 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94 Safari/537.36' };
  if (q.searchParams.get('referer')) h['Referer'] = q.searchParams.get('referer');
  if (req.headers.range) h['Range'] = req.headers.range;
  var extra = '';
  if (q.searchParams.get('referer')) extra += '&referer=' + encodeURIComponent(q.searchParams.get('referer'));
  if (q.searchParams.get('ua')) extra += '&ua=' + encodeURIComponent(q.searchParams.get('ua'));
  var ctrl = new AbortController();
  res.on('close', function () { ctrl.abort(); });
  try {
    var r = await fetch(alvo, { headers: h, redirect: 'follow', signal: ctrl.signal });
    var tipo = r.headers.get('content-type') || '';
    var final = r.url || alvo;
    var ehM3u8 = /mpegurl/i.test(tipo) || /\.m3u8(\?|$)/i.test(final);
    cors(res);
    if (ehM3u8) {
      var txt = await r.text();
      var corpo = reescreverM3u8(txt, final, extra);
      res.writeHead(r.status, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-store' });
      return res.end(corpo);
    }
    var out = { 'Content-Type': tipo || 'application/octet-stream' };
    ['content-length', 'content-range', 'accept-ranges'].forEach(function (k) { var v = r.headers.get(k); if (v) out[k] = v; });
    res.writeHead(r.status, out);
    if (!r.body) return res.end();
    Readable.fromWeb(r.body).on('error', function () { res.end(); }).pipe(res);
  } catch (e) {
    if (!res.headersSent) { cors(res); res.writeHead(502); }
    res.end('proxy: ' + (e && e.message));
  }
}

http.createServer(function (req, res) {
  var q = new URL(req.url, 'http://localhost');
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); return res.end(); }
  if (q.pathname === '/api/proxy') return proxy(req, res, q);
  var rel = decodeURIComponent(q.pathname);
  if (rel === '/') rel = '/index.html';
  var arq = path.join(RAIZ, rel);
  if (arq.indexOf(RAIZ) !== 0) { res.writeHead(403); return res.end(); }
  fs.stat(arq, function (err, st) {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('nao encontrado'); }
    /* Simulador de TV (node tools/simulador-tv.js, porta 3000): liga o preview ao Controle-LG.
       Se o simulador estiver desligado, o script falha em silencio e o preview segue normal. */
    if (rel === '/index.html') {
      var html = fs.readFileSync(arq, 'utf8').replace(/<head([^>]*)>/i, '<head$1><script src="http://localhost:3000/__sim.js"></script>');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(arq).pipe(res);
  });
}).listen(PORTA, '127.0.0.1', function () {
  console.log('Preview em http://localhost:' + PORTA + ' (com /api/proxy local)');
});
