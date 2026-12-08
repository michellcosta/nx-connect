/* SaimoPerf: perfil de desempenho (leve / medio / alto).
 * Ajuste "Desempenho": Auto, Leve, Medio, Alto. No Auto roda um micro teste curto
 * uma vez e guarda o resultado (localStorage nx_perf_ms). Aplica a classe
 * perf-<nivel> no <html>. Os limiares (ms) sao estimados: calibrar com o valor
 * que aparece no log ("perf · bench") em cada TV. */
(function () {
  var LIMIAR_ALTO = 80;   /* ms: abaixo disso = alto */
  var LIMIAR_MEDIO = 160; /* ms: abaixo disso = medio; acima = leve */
  var nivelAtual = 'medio';

  function bench() {
    var t0 = Date.now();
    var a = [], i;
    for (i = 0; i < 60000; i++) a.push((i * 7919) % 10007);
    a.sort(function (x, y) { return x - y; });
    var box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;width:10px;height:10px';
    for (i = 0; i < 400; i++) {
      var d = document.createElement('div');
      d.textContent = 'x' + i;
      box.appendChild(d);
    }
    document.body.appendChild(box);
    var h = box.offsetHeight; /* forca layout */
    document.body.removeChild(box);
    return Date.now() - t0 + (h ? 0 : 0);
  }

  function escolher() {
    var pref = 'auto';
    try { pref = (window.SaimoAjustes && SaimoAjustes.get('desempenho')) || 'auto'; } catch (e) {}
    if (pref === 'leve' || pref === 'medio' || pref === 'alto') return pref;
    var ms = 0;
    try { ms = parseInt(localStorage.getItem('nx_perf_ms') || '0', 10) || 0; } catch (e2) {}
    if (!ms) {
      ms = Math.max(1, bench());
      try { localStorage.setItem('nx_perf_ms', String(ms)); } catch (e3) {}
      if (window.SaimoDiagnostico) SaimoDiagnostico.logEvento('perf', 'bench: ' + ms + 'ms (alto < ' + LIMIAR_ALTO + ', medio < ' + LIMIAR_MEDIO + ')');
    }
    return ms < LIMIAR_ALTO ? 'alto' : (ms < LIMIAR_MEDIO ? 'medio' : 'leve');
  }

  function aplicar() {
    var n = escolher();
    var el = document.documentElement;
    el.className = el.className.replace(/\s*perf-(leve|medio|alto)/g, '') + ' perf-' + n;
    if (n !== nivelAtual && window.SaimoDiagnostico) SaimoDiagnostico.logEvento('perf', 'perfil: ' + n);
    nivelAtual = n;
    return n;
  }

  window.SaimoPerf = {
    aplicar: aplicar,
    nivel: function () { return nivelAtual; },
    refazerBench: function () { try { localStorage.removeItem('nx_perf_ms'); } catch (e) {} return aplicar(); }
  };
})();
