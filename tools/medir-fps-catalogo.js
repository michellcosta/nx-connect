#!/usr/bin/env node
/* Mede o FPS real de cada fonte do catalogo, sem tocar o canal na TV.
   Para cada fonte HLS: le a playlist (se for "mestre", escolhe a variante de maior
   resolucao), baixa o inicio de UM trecho recente (TS) e calcula o fps pelos carimbos
   de tempo (PTS) dos quadros de video. Trechos fMP4 e fontes que nao sao HLS ficam sem
   medicao (usa o FRAME-RATE da playlist mestre, quando existir).

   Uso:
     node tools/medir-fps-catalogo.js                       (catalogo remoto, todos os canais)
     node tools/medir-fps-catalogo.js --canal "Globo RJ"    (so canais cujo nome contem o texto)
     node tools/medir-fps-catalogo.js --limite 40           (so as 40 primeiras fontes)
     node tools/medir-fps-catalogo.js --arquivo nx-connect-webos/catalogo.txt
     opcoes: --paralelo 6  --bytes 700000  --saida relatorio-fps  (gera .csv e .json)
   So usa Node (sem dependencias). Baixa ~0,7 MB por fonte. */
'use strict';
process.on('uncaughtException', function (e) { console.log('(erro ignorado: ' + (e && e.message) + ')'); });
var fs = require('fs');
var http = require('http');
var https = require('https');
var urlMod = require('url');

var args = {};
for (var a = 2; a < process.argv.length; a++) {
  var k = process.argv[a];
  if (k.indexOf('--') === 0) { args[k.slice(2)] = (process.argv[a + 1] && process.argv[a + 1].indexOf('--') !== 0) ? process.argv[++a] : true; }
}
var CATALOGO = 'https://canais-saimo.pages.dev/catalogo.txt';
var PARALELO = parseInt(args.paralelo || '6', 10);
var BYTES = parseInt(args.bytes || '700000', 10);
var LIMITE = args.limite ? parseInt(args.limite, 10) : 0;
var SAIDA = args.saida || 'relatorio-fps';
var UA = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0 Safari/537.36';

function pegar(url, opt, maxBytes, cb, redir) {
  redir = redir || 0;
  var feito = false;
  function fim(e, buf, h) { if (feito) return; feito = true; cb(e, buf, h); }
  var u;
  try { u = urlMod.parse(url); } catch (e) { return fim(e); }
  var lib = u.protocol === 'http:' ? http : https;
  var h = { 'User-Agent': opt.agente || UA, 'Accept': '*/*' };
  if (opt.referer) h.Referer = opt.referer;
  var caminho = String(u.path || '/').replace(/[^!-~]/g, function (ch) { return encodeURIComponent(ch); });
  var req;
  try { req = lib.get({ hostname: u.hostname, port: u.port, path: caminho, headers: h, rejectUnauthorized: false }, function (res) {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redir < 5) {
      res.resume();
      return pegar(urlMod.resolve(url, res.headers.location), opt, maxBytes, fim, redir + 1);
    }
    if (res.statusCode !== 200) { res.resume(); return fim(new Error('HTTP ' + res.statusCode)); }
    var partes = [], total = 0;
    res.on('data', function (d) {
      partes.push(d); total += d.length;
      if (total >= maxBytes) { req.destroy(); fim(null, Buffer.concat(partes).slice(0, maxBytes), res.headers); }
    });
    res.on('end', function () { fim(null, Buffer.concat(partes), res.headers); });
    res.on('error', function (e) { if (!feito) fim(e); });
  });
  req.setTimeout(10000, function () { req.destroy(); fim(new Error('timeout')); });
  req.on('error', function (e) { fim(e); });
  } catch (eReq) { fim(eReq); }
}

/* ---------- catalogo ---------- */
function lerCatalogo(texto) {
  var canais = [], c = null, f = null;
  texto.split(/\r?\n/).forEach(function (l) {
    l = l.trim();
    if (!l || l[0] === '#') return;
    var i = l.indexOf(':');
    if (i < 0) return;
    var k = l.slice(0, i).trim().toLowerCase(), v = l.slice(i + 1).trim();
    if (k === 'canal') { c = { nome: v, fontes: [] }; canais.push(c); f = null; }
    else if (!c) return;
    else if (k === 'fonte') { f = { url: v, qualidade: '' }; c.fontes.push(f); }
    else if (f && k === 'qualidade') f.qualidade = v;
    else if (f && k === 'referer') f.referer = v;
    else if (f && (k === 'agente' || k === 'agent')) f.agente = v;
  });
  return canais;
}

/* ---------- playlist ---------- */
function lerMestre(texto, base) {
  var linhas = texto.split(/\r?\n/), melhor = null;
  for (var i = 0; i < linhas.length; i++) {
    if (linhas[i].indexOf('#EXT-X-STREAM-INF') !== 0) continue;
    var fr = /FRAME-RATE=([0-9.]+)/i.exec(linhas[i]);
    var rs = /RESOLUTION=([0-9]+)x([0-9]+)/i.exec(linhas[i]);
    var bw = /[^-]BANDWIDTH=([0-9]+)/i.exec(linhas[i]);
    var prox = '';
    for (var j = i + 1; j < linhas.length; j++) { if (linhas[j] && linhas[j][0] !== '#') { prox = linhas[j]; break; } }
    if (!prox) continue;
    var v = { url: urlMod.resolve(base, prox.trim()), fps: fr ? parseFloat(fr[1]) : 0, h: rs ? parseInt(rs[2], 10) : 0, bw: bw ? parseInt(bw[1], 10) : 0 };
    if (!melhor || v.h > melhor.h || (v.h === melhor.h && v.bw > melhor.bw)) melhor = v;
  }
  return melhor;
}
function ultimoTrecho(texto, base) {
  var linhas = texto.split(/\r?\n/), segs = [], mapa = null;
  for (var i = 0; i < linhas.length; i++) {
    var l = linhas[i].trim();
    if (l.indexOf('#EXT-X-MAP') === 0) mapa = true;
    if (l && l[0] !== '#') segs.push(urlMod.resolve(base, l));
  }
  if (!segs.length) return null;
  return { url: segs[Math.max(0, segs.length - 2)], fmp4: !!mapa };
}

/* ---------- MPEG-TS: fps pelos PTS do video ---------- */
function fpsDoTs(buf) {
  var ini = -1;
  for (var s = 0; s < 188 && ini < 0; s++) {
    if (buf[s] === 0x47 && buf[s + 188] === 0x47 && buf[s + 376] === 0x47) ini = s;
  }
  if (ini < 0) return null;
  var pmtPid = -1, vPid = -1, vTipo = 0, pts = [];
  for (var p = ini; p + 188 <= buf.length; p += 188) {
    if (buf[p] !== 0x47) continue;
    var pusi = (buf[p + 1] & 0x40) !== 0;
    var pid = ((buf[p + 1] & 0x1f) << 8) | buf[p + 2];
    var afc = (buf[p + 3] >> 4) & 3;
    var o = p + 4;
    if (afc === 2) continue;
    if (afc === 3) o += 1 + buf[o];
    if (pid === 0 && pusi && pmtPid < 0) {
      var ptr = buf[o]; o += 1 + ptr;
      if (buf[o] === 0x00) { var secLen = ((buf[o + 1] & 0x0f) << 8) | buf[o + 2];
        for (var q = o + 8; q + 4 <= o + 3 + secLen - 4; q += 4) {
          var prog = (buf[q] << 8) | buf[q + 1];
          if (prog !== 0) { pmtPid = ((buf[q + 2] & 0x1f) << 8) | buf[q + 3]; break; }
        }
      }
    } else if (pid === pmtPid && pusi && vPid < 0) {
      var ptr2 = buf[o]; o += 1 + ptr2;
      if (buf[o] === 0x02) {
        var sl = ((buf[o + 1] & 0x0f) << 8) | buf[o + 2];
        var pil = ((buf[o + 10] & 0x0f) << 8) | buf[o + 11];
        var e = o + 12 + pil, fimS = o + 3 + sl - 4;
        while (e + 5 <= fimS) {
          var tipo = buf[e], epid = ((buf[e + 1] & 0x1f) << 8) | buf[e + 2];
          var il = ((buf[e + 3] & 0x0f) << 8) | buf[e + 4];
          if (tipo === 0x1b || tipo === 0x24 || tipo === 0x02 || tipo === 0x01) { vPid = epid; vTipo = tipo; break; }
          e += 5 + il;
        }
      }
    } else if (pid === vPid && pusi) {
      if (buf[o] === 0 && buf[o + 1] === 0 && buf[o + 2] === 1 && (buf[o + 3] & 0xf0) === 0xe0 && (buf[o + 7] & 0x80)) {
        var t = ((buf[o + 9] >> 1) & 0x07) * 1073741824 + (buf[o + 10] << 22) + ((buf[o + 11] >> 1) << 15) + (buf[o + 12] << 7) + (buf[o + 13] >> 1);
        pts.push(t);
      }
    }
  }
  if (pts.length < 8) return { fps: null, quadros: pts.length, tipo: vTipo };
  pts.sort(function (x, y) { return x - y; });
  var d = [];
  for (var i = 1; i < pts.length; i++) { var dd = pts[i] - pts[i - 1]; if (dd > 0) d.push(dd); }
  if (!d.length) return { fps: null, quadros: pts.length, tipo: vTipo };
  d.sort(function (x, y) { return x - y; });
  var med = d[Math.floor(d.length / 2)];
  var fps = 90000 / med;
  /* campos entrelacados costumam trazer 2 quadros por PES; se saiu perto de 2x, avisa pelo valor */
  return { fps: Math.round(fps * 100) / 100, quadros: pts.length, tipo: vTipo };
}

/* ---------- uma fonte ---------- */
function medir(fonte, cb) {
  var r = { url: fonte.url, qualidade: fonte.qualidade, fps: null, declarado: null, obs: '' };
  var u = fonte.url;
  if (!/^https?:\/\//i.test(u)) { r.obs = 'nao-http'; return cb(r); }
  if (!/\.m3u8|\.txt(\?|$)/i.test(u)) { r.obs = 'nao-hls (so tocando)'; return cb(r); }
  pegar(u, fonte, 400000, function (e, b) {
    if (e) { r.obs = 'playlist: ' + e.message; return cb(r); }
    var t = b.toString('utf8');
    if (t.indexOf('#EXTM3U') === -1) { r.obs = 'nao e playlist'; return cb(r); }
    var m = t.indexOf('#EXT-X-STREAM-INF') !== -1 ? lerMestre(t, u) : null;
    function trecho(txt, base) {
      var seg = ultimoTrecho(txt, base);
      if (!seg) { r.obs = 'sem trechos'; return cb(r); }
      if (seg.fmp4 || /\.(m4s|mp4|cmfv)(\?|$)/i.test(seg.url)) { r.obs = 'fMP4 (sem medicao)'; return cb(r); }
      pegar(seg.url, fonte, BYTES, function (e2, bs) {
        if (e2) { r.obs = 'trecho: ' + e2.message; return cb(r); }
        var o = fpsDoTs(bs);
        if (!o) r.obs = 'trecho nao e TS';
        else if (o.fps === null) r.obs = 'poucos quadros (' + o.quadros + ')';
        else { r.fps = o.fps; r.obs = o.quadros + ' quadros'; }
        cb(r);
      });
    }
    if (m) {
      r.declarado = m.fps || null;
      pegar(m.url, fonte, 400000, function (e3, b3) {
        if (e3) { r.obs = 'variante: ' + e3.message; return cb(r); }
        trecho(b3.toString('utf8'), m.url);
      });
    } else trecho(t, u);
  });
}

/* ---------- main ---------- */
function main() {
  function seguir(txt) {
    var canais = lerCatalogo(txt);
    if (typeof args.canal === 'string') canais = canais.filter(function (c) { return c.nome.toLowerCase().indexOf(args.canal.toLowerCase()) >= 0; });
    var fila = [];
    canais.forEach(function (c) { c.fontes.forEach(function (f, i) { fila.push({ canal: c.nome, idx: i + 1, total: c.fontes.length, fonte: f }); }); });
    if (LIMITE) fila = fila.slice(0, LIMITE);
    console.log(canais.length + ' canais, ' + fila.length + ' fontes, ' + PARALELO + ' em paralelo...');
    var res = [], feitos = 0, pos = 0, ativos = 0;
    function prox() {
      while (ativos < PARALELO && pos < fila.length) {
        (function (it) {
          ativos++;
          medir(it.fonte, function (r) {
            r.canal = it.canal; r.fonte = it.idx + '/' + it.total;
            try { r.host = urlMod.parse(it.fonte.url).hostname; } catch (e) { r.host = ''; }
            res.push(r); feitos++; ativos--;
            var linha = '[' + feitos + '/' + fila.length + '] ' + it.canal + ' ' + r.fonte + ' ' + r.host + ' -> ' + (r.fps !== null ? r.fps + ' fps' : (r.declarado ? 'declarado ' + r.declarado : '-')) + ' (' + r.obs + ')';
            console.log(linha);
            if (feitos === fila.length) fimTudo(res); else prox();
          });
        })(fila[pos++]);
      }
    }
    if (!fila.length) return console.log('Nada para medir.');
    prox();
  }
  function fimTudo(res) {
    res.sort(function (a, b) { return a.canal < b.canal ? -1 : a.canal > b.canal ? 1 : parseInt(a.fonte, 10) - parseInt(b.fonte, 10); });
    var csv = ['canal;fonte;host;qualidade;fps_medido;fps_declarado;obs;url'];
    res.forEach(function (r) { csv.push([r.canal, r.fonte, r.host, r.qualidade, r.fps === null ? '' : r.fps, r.declarado || '', r.obs, r.url].join(';')); });
    fs.writeFileSync(SAIDA + '.csv', '﻿' + csv.join('\r\n'));
    fs.writeFileSync(SAIDA + '.json', JSON.stringify(res, null, 1));
    var com = res.filter(function (r) { return r.fps !== null; });
    var alto = com.filter(function (r) { return r.fps >= 50; });
    var h = {};
    com.forEach(function (r) { var k = Math.round(r.fps); h[k] = (h[k] || 0) + 1; });
    console.log('\nMedidas: ' + com.length + ' de ' + res.length + ' fontes. Distribuicao (fps arredondado: fontes): ' + JSON.stringify(h));
    console.log('Fontes com 50 fps ou mais: ' + alto.length);
    alto.forEach(function (r) { console.log('  ' + r.canal + ' ' + r.fonte + ' ' + r.host + ' ' + r.qualidade + ' ' + r.fps + ' fps'); });
    console.log('\nRelatorio: ' + SAIDA + '.csv e ' + SAIDA + '.json');
  }
  if (typeof args.arquivo === 'string') seguir(fs.readFileSync(args.arquivo, 'utf8'));
  else pegar(CATALOGO, {}, 5000000, function (e, b) {
    if (e) { console.error('Nao baixou o catalogo: ' + e.message); process.exit(1); }
    seguir(b.toString('utf8'));
  });
}
main();
