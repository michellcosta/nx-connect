/**
 * Abertura do NX Connect: animação em código (sem vídeo), com som sintetizado.
 *
 * Roda só na abertura a frio do app. Qualquer tecla ou clique pula.
 * Como não usa <video>, não disputa o decodificador único da LG com o player.
 * Tudo é ES5 e guiado por requestAnimationFrame (Chromium 38 do webOS 3.x):
 * sem Web Animations, sem variáveis CSS, sem máscaras CSS.
 *
 * Linha do tempo (s): 0,6 estria de luz · 1,3 estouro e logo · 1,9 brilho nas
 * letras · 2,5 CONNECT letra a letra · 3,0 linha de luz · 4,6 saída em fade.
 */
(function () {
  var FADE = 250;           // saída por tecla/clique
  var DURACAO = 5.05;       // fim natural, em segundos (inclui o fade de saída)
  var TETO = 9000;          // trava de segurança em ms

  var caixa = document.getElementById("abertura-app");
  var fila = [];
  var acabou = false;

  function avisar() {
    if (acabou) return;
    acabou = true;
    var lista = fila;
    fila = [];
    for (var i = 0; i < lista.length; i++) {
      try { lista[i](); } catch (e) {
        if (window.SaimoDiagnostico) SaimoDiagnostico.logEvento("abertura_callback_erro", (e && e.message) || "");
      }
    }
  }

  window.SaimoAbertura = {
    quandoTerminar: function (fn) {
      if (acabou) fn();
      else fila.push(fn);
    }
  };

  var jaIniciou = false;
  try {
    jaIniciou = sessionStorage.getItem('saimo_abertura_vista') === '1' ||
                localStorage.getItem('saimo_pular_abertura') === '1' ||
                !!(window.SaimoAjustes && SaimoAjustes.get('pularAbertura'));
  } catch (e) {}

  if (jaIniciou || !caixa) {
    if (caixa && caixa.parentNode) caixa.parentNode.removeChild(caixa);
    avisar();
    return;
  }
  try { sessionStorage.setItem('saimo_abertura_vista', '1'); } catch (e) {}

  function $(id) { return document.getElementById(id); }
  var camera = $("ab-camera"), fundo = $("ab-bg"), cv = $("ab-cv"), nucleo = $("ab-nucleo"),
      flare = $("ab-flare"), logo = $("ab-logo"), bloom = $("ab-bloom"), cvBrilho = $("ab-brilho"),
      nome = $("ab-nome"), linha = $("ab-linha");
  if (!camera || !cv || !logo) {
    if (caixa.parentNode) caixa.parentNode.removeChild(caixa);
    avisar();
    return;
  }

  /* ---------- utilidades ---------- */
  function agora() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function seg(t, ini, dur) { var p = (t - ini) / dur; return p < 0 ? 0 : (p > 1 ? 1 : p); }
  function out2(p) { return 1 - (1 - p) * (1 - p); }
  function out3(p) { var q = 1 - p; return 1 - q * q * q; }
  function out4(p) { var q = 1 - p; return 1 - q * q * q * q; }
  function io3(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function estilo(el, op, tf, filtro) {
    var s = el.style;
    s.opacity = op;
    s.webkitTransform = tf; s.transform = tf;
    if (filtro !== undefined) { s.webkitFilter = filtro; s.filter = filtro; }
  }

  /* letras do CONNECT */
  var letras = [], txt = "CONNECT";
  for (var li = 0; li < txt.length; li++) {
    var sp = document.createElement("span");
    sp.appendChild(document.createTextNode(txt.charAt(li)));
    nome.appendChild(sp);
    letras.push(sp);
  }

  /* ---------- partículas ---------- */
  var cx = cv.getContext("2d"), poeira = [], faiscas = [], leve = false;
  for (var pi = 0; pi < 70; pi++) {
    poeira.push({
      x: Math.random() * 1920, y: Math.random() * 1080, z: 0.25 + Math.random() * 0.75,
      v: 6 + Math.random() * 16, r: 0.6 + Math.random() * 1.8, f: Math.random() * 6.28,
      c: Math.random() < 0.6 ? "120,190,255" : "170,130,255"
    });
  }
  var explodiu = false;
  function explodir() {
    explodiu = true;
    for (var i = 0; i < 110; i++) {
      var ang = Math.random() * 6.28, vel = 220 + Math.random() * 900;
      faiscas.push({
        x: 960, y: 497, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel * 0.55,
        vida: 0, dur: 0.9 + Math.random() * 1.1, r: 1 + Math.random() * 2.6,
        c: Math.random() < 0.5 ? "110,210,255" : (Math.random() < 0.5 ? "190,150,255" : "255,255,255")
      });
    }
  }
  function particulas(t, dt, sai) {
    cx.clearRect(0, 0, 1920, 1080);
    if (leve) return;
    cx.globalCompositeOperation = "lighter";
    var ent = seg(t, 0.3, 1.0), i, p, a;
    for (i = 0; i < poeira.length; i++) {
      p = poeira[i];
      p.y -= p.v * p.z * dt;
      p.x += Math.sin(t * 0.6 + p.f) * 6 * dt;
      if (p.y < -10) { p.y = 1090; p.x = Math.random() * 1920; }
      a = (0.25 + 0.35 * Math.sin(t * 1.4 + p.f)) * p.z * ent * sai;
      if (a <= 0.01) continue;
      cx.fillStyle = "rgba(" + p.c + "," + a + ")";
      cx.beginPath(); cx.arc(p.x, p.y, p.r * p.z * 1.4, 0, 6.2832); cx.fill();
    }
    var amort = Math.pow(0.05, dt);
    for (i = faiscas.length - 1; i >= 0; i--) {
      var f = faiscas[i];
      f.vida += dt;
      if (f.vida > f.dur) { faiscas.splice(i, 1); continue; }
      var k = f.vida / f.dur;
      f.vx *= amort; f.vy *= amort;
      f.x += f.vx * dt; f.y += f.vy * dt + 14 * dt;
      var al = (1 - k) * (1 - k) * sai;
      cx.fillStyle = "rgba(" + f.c + "," + al + ")";
      cx.beginPath(); cx.arc(f.x, f.y, f.r * (1 - k * 0.6), 0, 6.2832); cx.fill();
      cx.fillStyle = "rgba(" + f.c + "," + (al * 0.18) + ")";
      cx.beginPath(); cx.arc(f.x, f.y, f.r * 5 * (1 - k * 0.6), 0, 6.2832); cx.fill();
    }
  }

  /* ---------- brilho que percorre as letras (canvas, sem máscara CSS) ---------- */
  var imgLogo = new Image(), logoPronto = false, bx = cvBrilho ? cvBrilho.getContext("2d") : null;
  imgLogo.onload = function () { logoPronto = true; };
  imgLogo.src = "nx-logo.png";
  function brilho(p) {
    if (!bx || !logoPronto) return;
    var W = cvBrilho.width, H = cvBrilho.height;
    bx.setTransform(1, 0, 0, 1, 0, 0);
    bx.globalCompositeOperation = "source-over";
    bx.clearRect(0, 0, W, H);
    if (p <= 0 || p >= 1) return;
    var e = 1 - Math.pow(1 - p, 2.2);
    var c = W * (1.3 - 1.6 * e), meia = 170;
    bx.setTransform(1, 0, -0.27, 1, 0.27 * (H / 2), 0);
    var g = bx.createLinearGradient(c - meia, 0, c + meia, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    bx.fillStyle = g;
    bx.fillRect(c - meia, 0, meia * 2, H);
    bx.setTransform(1, 0, 0, 1, 0, 0);
    bx.globalCompositeOperation = "destination-in";
    bx.drawImage(imgLogo, 0, 0, W, H);
    bx.globalCompositeOperation = "source-over";
  }

  /* ---------- som (Web Audio, sintetizado) ---------- */
  var ac = null, mestre = null;
  function ruido(ctx, dur) {
    var n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function iniciarSom() {
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      var ctx = new C();
      if (ctx.state === "suspended" && ctx.resume) { try { ctx.resume(); } catch (e0) {} }
      if (ctx.state === "suspended") { try { ctx.close(); } catch (e1) {} return; }
      ac = ctx;
      var T = ctx.currentTime + 0.05;
      mestre = ctx.createGain(); mestre.gain.value = 0.55;
      var comp = ctx.createDynamicsCompressor(); mestre.connect(comp); comp.connect(ctx.destination);
      var tam = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, tam, ctx.sampleRate), c, i;
      for (c = 0; c < 2; c++) {
        var d = ir.getChannelData(c);
        for (i = 0; i < tam; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / tam, 2.6);
      }
      var rev = ctx.createConvolver(); rev.buffer = ir;
      var revG = ctx.createGain(); revG.gain.value = 0.55; rev.connect(revG); revG.connect(mestre);
      var env = function (g, t, a, pico, dec) {
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(pico, t + a);
        g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
      };
      var osc = function (tipo, f0, f1, t, a, dec, pico, reverb) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = tipo;
        o.frequency.setValueAtTime(f0, t);
        if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + dec);
        env(g, t, a, pico, dec);
        o.connect(g); g.connect(mestre); if (reverb) g.connect(rev);
        o.start(t); o.stop(t + a + dec + 0.1);
      };
      var sopro = function (t, dur, tipo, f0, f1, q, pico, a) {
        var n = ctx.createBufferSource(); n.buffer = ruido(ctx, dur + 0.2);
        var f = ctx.createBiquadFilter(); f.type = tipo; f.Q.value = q;
        f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
        var g = ctx.createGain(); env(g, t, a, pico, dur - a);
        n.connect(f); f.connect(g); g.connect(mestre); g.connect(rev);
        n.start(t); n.stop(t + dur + 0.2);
      };
      osc("sine", 48, 120, T + 0.3, 1.0, 0.02, 0.22);
      sopro(T + 0.3, 1.0, "lowpass", 120, 2600, 1, 0.25, 0.9);
      sopro(T + 0.6, 1.1, "bandpass", 500, 5200, 4, 0.16, 0.6);
      osc("sine", 92, 34, T + 1.3, 0.005, 1.5, 0.95);
      sopro(T + 1.3, 0.5, "highpass", 2500, 9000, 0.7, 0.35, 0.004);
      osc("triangle", 220, 110, T + 1.3, 0.005, 0.6, 0.18);
      var sinos = [1568, 2093, 2349, 2794, 3136, 4186], k;
      for (k = 0; k < sinos.length; k++) osc("sine", sinos[k], null, T + 1.9 + k * 0.17, 0.004, 1.4, 0.07, true);
      for (k = 0; k < 7; k++) osc("sine", 1180 + k * 70, null, T + 2.5 + k * 0.075, 0.004, 0.09, 0.06, true);
      var acorde = [220, 329.6, 440, 659.3];
      for (k = 0; k < acorde.length; k++) osc("sine", acorde[k], null, T + 3.0, 0.5, 1.4, 0.055, true);
      mestre.gain.setValueAtTime(0.55, T + 4.4);
      mestre.gain.linearRampToValueAtTime(0, T + 5.0);
    } catch (e) {
      if (window.SaimoDiagnostico) SaimoDiagnostico.logEvento("abertura_som_erro", (e && e.message) || "");
    }
  }
  function pararSom() {
    if (!ac) return;
    var ctx = ac; ac = null;
    try {
      mestre.gain.cancelScheduledValues(ctx.currentTime);
      mestre.gain.setValueAtTime(mestre.gain.value, ctx.currentTime);
      mestre.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
    } catch (e) {}
    setTimeout(function () { try { if (ctx.close) ctx.close(); } catch (e2) {} }, 400);
  }

  /* ---------- saída ---------- */
  var saindo = false, encerrando = false, rodando = true, teto = null;

  function remover() {
    if (encerrando) return;
    encerrando = true;
    rodando = false;
    clearTimeout(teto);
    pararSom();
    if (caixa.parentNode) caixa.parentNode.removeChild(caixa);
    avisar();
  }
  function sair(suave) {
    if (saindo) return;
    saindo = true;
    pararSom();
    if (!suave) { remover(); return; }
    caixa.className += " saindo";
    caixa.style.webkitTransition = "opacity " + FADE + "ms linear";
    caixa.style.transition = "opacity " + FADE + "ms linear";
    caixa.style.opacity = "0";
    setTimeout(remover, FADE);
  }

  document.addEventListener("keydown", function (e) {
    if (!document.getElementById("abertura-app")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    sair(true);
  }, true);
  caixa.addEventListener("click", function () { sair(true); });
  teto = setTimeout(function () { sair(false); }, TETO);

  /* ---------- quadro a quadro ---------- */
  var t0 = agora(), ultimo = t0, lentos = 0, somTocou = false;

  function quadro() {
    if (!rodando) return;
    var n = agora(), t = (n - t0) / 1000, dt = Math.min((n - ultimo) / 1000, 0.05);
    if (n - ultimo > 80) { lentos++; if (lentos > 10 && !leve) { leve = true; } }
    ultimo = n;
    if (!somTocou) { somTocou = true; iniciarSom(); t0 = agora(); t = 0; }

    var sai = t > 4.45 ? Math.max(1 - (t - 4.45) / 0.45, 0) : 1;

    // câmera: aproximação lenta
    var s = 1.14 - 0.14 * out3(seg(t, 0, 5));
    estilo(camera, 1, "scale(" + s + ")");
    fundo.style.opacity = out2(seg(t, 0, 1.1));

    // estria de luz anamórfica
    var pf = seg(t, 0.6, 1.7), sx, of;
    if (pf <= 0) { sx = 0; of = 0; }
    else if (pf < 0.45) { sx = 0.55 * (pf / 0.45); of = pf / 0.45; }
    else if (pf < 0.7) { sx = 0.55 + 0.45 * ((pf - 0.45) / 0.25); of = 1; }
    else { sx = 1 + 0.15 * ((pf - 0.7) / 0.3); of = 1 - (pf - 0.7) / 0.3; }
    estilo(flare, of, "scaleX(" + sx + ")");

    // núcleo de luz
    var pn = seg(t, 1.15, 1.1), sn, on;
    if (pn <= 0) { sn = 0.2; on = 0; }
    else if (pn < 0.25) { sn = 0.2 + 0.8 * (pn / 0.25); on = pn / 0.25; }
    else { sn = 1 + 1.6 * ((pn - 0.25) / 0.75); on = 1 - (pn - 0.25) / 0.75; }
    estilo(nucleo, on, "scale(" + sn + ")");

    // logo: sai do foco e se firma
    var pl = seg(t, 1.3, 1.1), q = Math.min(pl / 0.6, 1);
    var desfoque = 26 * (1 - out3(q)), brilhoL = pl < 0.6 ? 2.2 - 1.05 * out2(q) : 1.15 - 0.15 * ((pl - 0.6) / 0.4);
    var filtroLogo = (pl > 0 && pl < 1 && !leve) ? "blur(" + desfoque + "px) brightness(" + brilhoL + ")" : "none";
    estilo(logo, out3(q), "scale(" + (1.22 - 0.22 * out4(q)) + ")", filtroLogo);

    // halo luminoso atrás do logo
    var pb = seg(t, 1.3, 1.8), ob = pb < 0.25 ? 0.95 * (pb / 0.25) : 0.95 - 0.57 * ((pb - 0.25) / 0.75);
    bloom.style.opacity = pb <= 0 ? 0 : ob;

    if (t >= 1.35 && !explodiu) explodir();
    brilho(seg(t, 1.9, 1.1));

    // CONNECT, letra por letra
    for (var i = 0; i < letras.length; i++) {
      var pp = out3(seg(t, 2.5 + i * 0.075, 0.65));
      var ls = letras[i].style;
      ls.opacity = pp;
      ls.webkitTransform = "translateY(" + (16 * (1 - pp)) + "px)";
      ls.transform = ls.webkitTransform;
    }
    var pk = out4(seg(t, 3.0, 0.9));
    estilo(linha, pk, "scaleX(" + pk + ")");

    particulas(t, dt, sai);

    // saída
    var ps = seg(t, 4.6, 0.45);
    if (!saindo) caixa.style.opacity = 1 - ps * ps;

    if (t >= DURACAO) { remover(); return; }
    requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
})();
