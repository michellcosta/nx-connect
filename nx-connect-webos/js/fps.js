/* Medicao de FPS do video: a cada 5 s le os quadros mostrados/perdidos do <video> e,
   a cada 15 s de reproducao, grava no diagnostico (nx-conexao.pages.dev/log) uma linha
   "fps · 29 fps · 1920x1080 · perdidos 0% · MSE". Nao mexe na reproducao. */
(function () {
  'use strict';
  var PASSO = 5000;
  var A_CADA = 3; /* amostras por linha de log (3 x 5 s = 15 s) */
  var ult = null;
  var acc = { n: 0, ms: 0, quadros: 0, perdidos: 0, minFps: 999 };

  function achar() {
    var ids = ['video-element', 'vod-video-element', 'vod-video'];
    for (var i = 0; i < ids.length; i++) {
      var e = document.getElementById(ids[i]);
      if (e && e.tagName === 'VIDEO' && !e.paused && !e.ended && e.readyState >= 3 && e.getVideoPlaybackQuality) return e;
    }
    var vs = document.getElementsByTagName('video');
    for (var j = 0; j < vs.length; j++) {
      var v = vs[j];
      if (!v.paused && !v.ended && v.readyState >= 3 && v.getVideoPlaybackQuality && v.videoWidth) return v;
    }
    return null;
  }

  function zerar() { acc = { n: 0, ms: 0, quadros: 0, perdidos: 0, minFps: 999 }; ult = null; }

  function amostrar() {
    var v;
    try { v = achar(); } catch (e) { v = null; }
    if (!v) { zerar(); return; }
    var q = v.getVideoPlaybackQuality();
    var agora = Date.now();
    var chave = v.currentSrc || v.src || '';
    if (!ult || ult.chave !== chave || q.totalVideoFrames < ult.total) {
      ult = { t: agora, total: q.totalVideoFrames, perdidos: q.droppedVideoFrames, chave: chave };
      acc = { n: 0, ms: 0, quadros: 0, perdidos: 0, minFps: 999 };
      return;
    }
    var dt = agora - ult.t;
    var dq = q.totalVideoFrames - ult.total;
    var dp = q.droppedVideoFrames - ult.perdidos;
    ult.t = agora; ult.total = q.totalVideoFrames; ult.perdidos = q.droppedVideoFrames;
    if (dt <= 0) return;
    var fps = dq * 1000 / dt;
    acc.n++; acc.ms += dt; acc.quadros += dq; acc.perdidos += dp;
    if (fps < acc.minFps) acc.minFps = fps;
    if (acc.n < A_CADA) return;
    var fpsMedio = acc.quadros * 1000 / acc.ms;
    var pctPerd = acc.quadros > 0 ? Math.round(acc.perdidos * 100 / acc.quadros) : 0;
    var origem = /^blob:/.test(chave) ? 'MSE (hls.js/mpegts)' : 'nativo';
    var buf = 0;
    try { if (v.buffered && v.buffered.length) buf = Math.round((v.buffered.end(v.buffered.length - 1) - v.currentTime) * 10) / 10; } catch (eB) {}
    var quem = '';
    try {
      var pl = window.SaimoPlayerAtual;
      if (pl && pl.currentChannel) {
        var ch = pl.currentChannel;
        var idx = pl.currentSourceIndex || 0;
        var tot = ch.sources ? ch.sources.length : 0;
        var host = (ch.sources && ch.sources[idx] && pl.hostDaFonte) ? pl.hostDaFonte(ch.sources[idx]) : '';
        quem = (ch.name || ch.title || '?') + ' · fonte ' + (idx + 1) + '/' + tot + (host ? ' (' + host + ')' : '') +
          (pl.getEngineName ? ' · ' + pl.getEngineName() : '') + ' · ';
      }
    } catch (eQ) {}
    var txt = quem + Math.round(fpsMedio * 10) / 10 + ' fps (min ' + Math.round(acc.minFps * 10) / 10 + ') · ' +
      v.videoWidth + 'x' + v.videoHeight + ' · perdidos ' + pctPerd + '% · ' + origem +
      ' · buffer ' + buf + 's · taxa ' + v.playbackRate;
    if (window.SaimoDiagnostico && SaimoDiagnostico.logEvento) {
      SaimoDiagnostico.logEvento(fpsMedio < 20 ? 'fps_baixo' : 'fps', txt);
    }
    try { aprender(fpsMedio); } catch (eA) {}
    acc = { n: 0, ms: 0, quadros: 0, perdidos: 0, minFps: 999 };
  }

  /* ---- Aprendizado de fonte por FPS (canais ao vivo) ----
     Guarda, por canal + fonte (host e qualidade), a media de FPS medida enquanto o usuario
     assiste. Ao abrir o canal, as fontes que mostraram FPS bom vao para a frente e as que
     mostraram FPS ruim vao para o fim; as nao medidas ficam no meio, na ordem do catalogo
     (assim tambem sao testadas). Se a fonte preferida falhar, o app segue pelas proximas. */
  var CHAVE = 'nx_fps_fontes';
  var FPS_BOM = 27;      /* media >= isso: sobe para o inicio */
  var FPS_RUIM = 24;     /* media < isso: desce para o fim */
  var MIN_AMOSTRAS = 2;  /* janelas de 15 s (>= 30 s de video) antes de confiar */
  var VALIDADE = 14 * 24 * 3600 * 1000;

  function ler() {
    try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; }
  }
  function gravar(d) {
    try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch (e) {}
  }
  function nomeCanal(ch) { return String(ch && (ch.name || ch.title) || '').toLowerCase(); }
  function idFonte(pl, src) {
    var h = pl.hostDaFonte ? pl.hostDaFonte(src) : '';
    if (!h) return '';
    return h + '|' + String(src.quality || '');
  }

  function aprender(fps) {
    var pl = window.SaimoPlayerAtual;
    if (!pl || !pl.currentChannel || !pl.isLive) return;
    var ch = pl.currentChannel;
    var src = ch.sources && ch.sources[pl.currentSourceIndex || 0];
    var nome = nomeCanal(ch);
    var id = src ? idFonte(pl, src) : '';
    if (!nome || !id || !(fps > 0)) return;
    var d = ler();
    var c = d[nome] || (d[nome] = {});
    var e = c[id];
    if (!e) e = c[id] = { fps: fps, n: 1, t: Date.now() };
    else if (!e.n) { e.fps = fps; e.n = 1; e.t = Date.now(); }
    else { e.fps = e.fps * 0.6 + fps * 0.4; e.n++; e.t = Date.now(); }
    gravar(d);
  }

  /* Reordena channel.sources (no lugar). Devolve true se mudou algo. */
  function ordenar(channel, pl) {
    try {
      var fontes = channel && channel.sources;
      var nome = nomeCanal(channel);
      if (!fontes || fontes.length < 2 || !nome) return false;
      var c = ler()[nome] || {};
      var semente = window.SAIMO_FPS_SEMENTE && window.SAIMO_FPS_SEMENTE[nome];
      var agora = Date.now();
      var itens = [];
      for (var i = 0; i < fontes.length; i++) {
        var id = idFonte(pl, fontes[i]);
        var e = id && c[id];
        var fps = null;
        if (e && e.n >= MIN_AMOSTRAS && agora - e.t < VALIDADE) fps = e.fps;
        else if (e && e.decl > 0 && agora - (e.dt || 0) < VALIDADE) fps = e.decl; /* declarado na playlist */
        if (fps === null && semente && semente[fontes[i].url ? String(fontes[i].url).split('?')[0] : '']) fps = semente[String(fontes[i].url).split('?')[0]]; /* medido no PC */
        itens.push({ s: fontes[i], i: i, fps: fps });
      }
      var bons = [], meio = [], ruins = [];
      for (var k = 0; k < itens.length; k++) {
        var it = itens[k];
        if (it.fps === null) meio.push(it);
        else if (it.fps >= FPS_BOM) bons.push(it);
        else if (it.fps < FPS_RUIM) ruins.push(it);
        else meio.push(it);
      }
      if (!bons.length && !ruins.length) return false;
      bons.sort(function (a, b) { return b.fps - a.fps || a.i - b.i; });
      var novo = bons.concat(meio, ruins);
      var mudou = false;
      for (var m = 0; m < novo.length; m++) if (novo[m].i !== m) { mudou = true; break; }
      if (!mudou) return false;
      for (var n = 0; n < novo.length; n++) fontes[n] = novo[n].s;
      if (window.SaimoDiagnostico && SaimoDiagnostico.linha) {
        SaimoDiagnostico.linha('fontes reordenadas por FPS · ' + nome + ' · ' + bons.length + ' boa(s), ' + ruins.length + ' ruim(ns)');
      }
      return true;
    } catch (e) { return false; }
  }

  /* ---- Leitura do FRAME-RATE declarado nas playlists HLS (sem tocar o canal) ----
     Depois que o canal ao vivo comeca a tocar, le em segundo plano a playlist de cada fonte
     do canal e guarda o FRAME-RATE da variante de maior resolucao. Vale so como palpite
     (a medicao real do FPS prevalece). Nem todo servidor informa o atributo ou permite a
     leitura; nesses casos a fonte fica sem palpite. */
  var PROBE_TIMEOUT = 6000;
  var PROBE_MAX = 12;
  var ultCanalProbe = null;
  var probando = false;

  function lerFrameRate(texto) {
    if (!texto || texto.indexOf('#EXTM3U') === -1) return { ok: false, fps: null };
    var linhas = String(texto).split(/\r?\n/);
    var melhor = null;
    for (var i = 0; i < linhas.length; i++) {
      var l = linhas[i];
      if (l.indexOf('#EXT-X-STREAM-INF') !== 0) continue;
      var fr = /FRAME-RATE=([0-9.]+)/i.exec(l);
      var rs = /RESOLUTION=([0-9]+)x([0-9]+)/i.exec(l);
      var bw = /[^-]BANDWIDTH=([0-9]+)/i.exec(l);
      var v = { fps: fr ? parseFloat(fr[1]) : 0, h: rs ? parseInt(rs[2], 10) : 0, bw: bw ? parseInt(bw[1], 10) : 0 };
      if (!melhor || v.h > melhor.h || (v.h === melhor.h && v.bw > melhor.bw)) melhor = v;
    }
    return { ok: true, fps: melhor && melhor.fps > 0 ? melhor.fps : null };
  }

  function baixar(url, depois) {
    var feito = false;
    function fim(t) { if (feito) return; feito = true; depois(t); }
    try {
      var ctrl = window.AbortController ? new AbortController() : null;
      var tm = setTimeout(function () { if (ctrl) { try { ctrl.abort(); } catch (e) {} } fim(''); }, PROBE_TIMEOUT);
      fetch(url, ctrl ? { signal: ctrl.signal, cache: 'no-store' } : { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.text() : '';
      }).then(function (t) { clearTimeout(tm); fim(t || ''); }, function () { clearTimeout(tm); fim(''); });
    } catch (e) { fim(''); }
  }

  function probarFonte(pl, src, depois) {
    if (!src || !src.url) { depois(null); return; }
    var url = src.url;
    var direto = function (t) {
      var r = lerFrameRate(t);
      if (r.ok) { depois(r); return; }
      /* CORS ou cabecalho exigido: tenta pelo proxy do app */
      if (window.SaimoAPI && SaimoAPI.proxyUrl) {
        baixar(SaimoAPI.proxyUrl(src), function (t2) { depois(lerFrameRate(t2)); });
      } else depois(r);
    };
    baixar(url, direto);
  }

  function probarCanal(pl, ch) {
    var fontes = (ch.sources || []).slice(0, PROBE_MAX);
    var nome = nomeCanal(ch);
    var achados = [];
    var pos = 0;
    function proximo() {
      if (pl.currentChannel !== ch || !pl.isLive) { probando = false; return; }
      if (pos >= fontes.length) {
        probando = false;
        if (achados.length && window.SaimoDiagnostico && SaimoDiagnostico.linha) {
          SaimoDiagnostico.linha('frame-rate declarado · ' + nome + ' · ' + achados.join(', '));
        }
        return;
      }
      var src = fontes[pos++];
      var id = idFonte(pl, src);
      var ehHls = pl.ehHls ? pl.ehHls(src && src.url) : /\.m3u8/i.test(String(src && src.url || ''));
      var d = ler();
      var e = id && d[nome] && d[nome][id];
      if (!id || !ehHls || (e && e.dt && Date.now() - e.dt < VALIDADE)) { setTimeout(proximo, 0); return; }
      probarFonte(pl, src, function (r) {
        try {
          var dd = ler();
          var cc = dd[nome] || (dd[nome] = {});
          var ee = cc[id] || (cc[id] = {});
          if (r && r.ok) {
            ee.decl = r.fps || 0;
            ee.dt = Date.now();
            if (r.fps) achados.push(pl.hostDaFonte(src) + (src.quality ? ' ' + src.quality : '') + ' ' + r.fps + ' fps');
          } else {
            ee.dt = Date.now() - VALIDADE + 24 * 3600 * 1000; /* nao leu: tenta de novo em 1 dia */
            ee.decl = 0;
          }
          gravar(dd);
        } catch (e2) {}
        setTimeout(proximo, 200);
      });
    }
    proximo();
  }

  function vigiarCanal() {
    try {
      var pl = window.SaimoPlayerAtual;
      if (!pl || !pl.isLive || !pl.currentChannel || !pl._fonteTocou || probando) return;
      var ch = pl.currentChannel;
      if (ch === ultCanalProbe) return;
      if (!ch.sources || ch.sources.length < 1) return;
      ultCanalProbe = ch;
      probando = true;
      setTimeout(function () { probarCanal(pl, ch); }, 4000);
    } catch (e) { probando = false; }
  }
  setInterval(vigiarCanal, 3000);

  window.SaimoFpsFontes = { ordenar: ordenar, lerFrameRate: lerFrameRate };

  setInterval(amostrar, PASSO);
})();
