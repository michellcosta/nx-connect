#!/usr/bin/env node
/* Gera nx-connect-webos/js/fps-semente.js a partir do relatorio do medir-fps-catalogo.js.
   Uso: node tools/gerar-semente-fps.js "arquivos temporarios/relatorio-fps.json" */
'use strict';
var fs = require('fs');
var entrada = process.argv[2] || 'relatorio-fps.json';
var r = JSON.parse(fs.readFileSync(entrada, 'utf8'));
var m = {}, n = 0;
r.forEach(function (x) {
  if (x.fps === null || !(x.fps > 0)) return;
  var c = String(x.canal || '').toLowerCase();
  var u = String(x.url || '').split('?')[0];
  if (!c || !u) return;
  (m[c] = m[c] || {})[u] = Math.round(x.fps * 10) / 10; n++;
});
var js = '/* Semente de FPS por fonte (gerada por tools/gerar-semente-fps.js; ' + n + ' fontes medidas no PC). */\n' +
  'window.SAIMO_FPS_SEMENTE = ' + JSON.stringify(m) + ';\n';
fs.writeFileSync('nx-connect-webos/js/fps-semente.js', js);
console.log(n + ' fontes em ' + Object.keys(m).length + ' canais -> nx-connect-webos/js/fps-semente.js (' + js.length + ' bytes)');
