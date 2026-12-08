/* Gera o IPK do NX Connect BETA (com.nxconnect.tv.beta), instalavel ao lado do oficial.
 * Nao altera nx-connect-webos/: copia para uma pasta temporaria, troca id/title no
 * appinfo.json e empacota la. Saida: nxconnect.tv.beta_<versao>.ipk na raiz do repo.
 *   node tools/empacotar-beta.js
 */
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');

var RAIZ = path.join(__dirname, '..');
var APP = path.join(RAIZ, 'nx-connect-webos');
var EXCLUI = ['worker', 'dist', '.git', '__pycache__', 'src', 'empacotar.sh', '.gitignore'];

function exclui(nome) {
  return EXCLUI.indexOf(nome) !== -1 || /\.(py|md)$/.test(nome);
}

function copiar(de, para) {
  fs.mkdirSync(para, { recursive: true });
  fs.readdirSync(de).forEach(function (nome) {
    if (exclui(nome)) return;
    var a = path.join(de, nome);
    var b = path.join(para, nome);
    if (fs.statSync(a).isDirectory()) copiar(a, b);
    else fs.copyFileSync(a, b);
  });
}

console.log('[1/3] Build (src -> js, validacao ES5)...');
cp.execSync('npm run build', { cwd: RAIZ, stdio: 'inherit' });

console.log('[2/3] Montando pasta do Beta...');
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nxbeta-'));
var stage = path.join(tmp, 'app');
copiar(APP, stage);

var infoPath = path.join(stage, 'appinfo.json');
var info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
info.id = 'com.nxconnect.tv.beta';
info.title = 'NX Connect Beta';
fs.writeFileSync(infoPath, JSON.stringify(info, null, 2));
/* index.html le window.SAIMO_BETA para saber que esta no Beta. */
fs.writeFileSync(path.join(stage, 'js', 'beta.js'), 'window.SAIMO_BETA = true;\n');
var htmlPath = path.join(stage, 'index.html');
var html = fs.readFileSync(htmlPath, 'utf8');
var alvo = '<script src="js/versao.js"></script>';
if (html.indexOf(alvo) === -1) { console.error('index.html sem ' + alvo); process.exit(1); }
fs.writeFileSync(htmlPath, html.replace(alvo, '<script src="js/beta.js"></script>\n  ' + alvo));

/* ---- Otimizacoes de abertura (so no pacote; o codigo-fonte fica intacto) ---- */
var terser = require('terser');
var acorn = require('acorn');
var vm = require('vm');

function kb(n) { return Math.round(n / 1024) + ' KB'; }

async function otimizar() {
  var jsDir = path.join(stage, 'js');
  var antes = 0, depois = 0;

  /* 1) channels_data.js: objeto literal -> JSON.parse (parse bem mais rapido na TV) */
  var cdPath = path.join(jsDir, 'channels_data.js');
  if (fs.existsSync(cdPath)) {
    var src = fs.readFileSync(cdPath, 'utf8');
    var ctx = { window: {} };
    vm.runInNewContext(src, ctx);
    if (!ctx.window.SAIMO_CHANNELS_DATA) throw new Error('channels_data.js nao definiu SAIMO_CHANNELS_DATA');
    var json = JSON.stringify(ctx.window.SAIMO_CHANNELS_DATA);
    fs.writeFileSync(cdPath, 'window.SAIMO_CHANNELS_DATA=JSON.parse(' + JSON.stringify(json) + ');\n');
    console.log('  channels_data.js: ' + kb(src.length) + ' -> ' + kb(json.length) + ' (JSON.parse)');
  }

  /* 2) hls.min.js sai da abertura: entra depois que a abertura termina (+3 s).
        Sem Hls o player usa o decodificador nativo da LG (caminho que ja existe). */
  var htmlPath2 = path.join(stage, 'index.html');
  var h = fs.readFileSync(htmlPath2, 'utf8');
  var tagHls = /[ \t]*<script src="js\/hls\.min\.js[^"]*"><\/script>\r?\n/;
  if (!tagHls.test(h)) throw new Error('index.html sem tag do hls.min.js');
  var loader = '  <script>(function(){function c(){var s=document.createElement("script");s.src="js/hls.min.js";' +
    's.onload=function(){try{if(window.SaimoDiagnostico)SaimoDiagnostico.logEvento("perf","hls.js carregado sob demanda")}catch(e){}};' +
    'document.body.appendChild(s)}function g(){setTimeout(c,3000)}' +
    'if(window.SaimoAbertura)SaimoAbertura.quandoTerminar(g);else g()})();</script>\n';
  fs.writeFileSync(htmlPath2, h.replace(tagHls, loader));

  /* 3) terser em todos os js/ (menos .min e vod_data.js, que e so dado) */
  var arquivos = fs.readdirSync(jsDir).filter(function (f) {
    return /\.js$/.test(f) && !/\.min\.js$/.test(f) && f !== 'vod_data.js' && f !== 'channels_data.js';
  });
  for (var i = 0; i < arquivos.length; i++) {
    var fp = path.join(jsDir, arquivos[i]);
    var code = fs.readFileSync(fp, 'utf8');
    var r = await terser.minify(code, {
      ecma: 5,
      compress: { passes: 1, ecma: 5 },
      mangle: { keep_fnames: true },
      format: { ecma: 5, comments: false }
    });
    if (!r.code) throw new Error('terser falhou em ' + arquivos[i]);
    acorn.parse(r.code, { ecmaVersion: 5 }); /* continua ES5 */
    fs.writeFileSync(fp, r.code);
    antes += code.length; depois += r.code.length;
  }
  console.log('  terser: ' + arquivos.length + ' arquivos, ' + kb(antes) + ' -> ' + kb(depois));
}

(async function () {
  if (process.argv.indexOf('--preview') !== -1) {
    /* Pasta para abrir no navegador (sem otimizar nem empacotar): .preview-beta/ */
    var pv = path.join(RAIZ, '.preview-beta');
    fs.rmSync(pv, { recursive: true, force: true });
    copiar(stage, pv);
    /* shim de teste: streams de exemplo (so no preview, ativa com ?teste=1) */
    fs.copyFileSync(path.join(__dirname, 'preview-shim.js'), path.join(pv, 'js', 'preview-shim.js'));
    var ph = path.join(pv, 'index.html');
    var htxt = fs.readFileSync(ph, 'utf8');
    fs.writeFileSync(ph, htxt.replace('<script src="js/beta.js"></script>', '<script src="js/preview-shim.js"></script> <script src="js/beta.js"></script>'));
    console.log('Preview em ' + pv);
    return;
  }
  console.log('[2.5/3] Otimizando (terser, JSON, hls sob demanda)...');
  await otimizar();
console.log('[3/3] ares-package...');
var saida = path.join(tmp, 'out');
fs.mkdirSync(saida);
cp.execSync('npx -p @webosose/ares-cli ares-package "' + stage + '" -o "' + saida + '"', {
  cwd: RAIZ,
  stdio: 'inherit'
});

var ipk = fs.readdirSync(saida).filter(function (f) { return /\.ipk$/.test(f); })[0];
if (!ipk) { console.error('IPK nao foi gerado.'); process.exit(1); }
var destino = path.join(RAIZ, 'nxconnect.tv.beta_' + info.version + '.ipk');
fs.copyFileSync(path.join(saida, ipk), destino);
console.log('Pronto: ' + destino);
})().catch(function (e) { console.error(e); process.exit(1); });
