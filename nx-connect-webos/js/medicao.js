/* Medicao de desempenho (so registra; nao muda comportamento).
 * Escreve em SaimoDiagnostico.logEvento("perf", ...):
 *  - abertura: do inicio da navegacao ate load e ate o 1o quadro depois do load
 *  - bytes de JS/CSS carregados e quantidade de scripts
 *  - nos no DOM (no load e 5 s depois)
 *  - resposta ao controle: tempo da tecla ate o quadro seguinte (media/p95/pior de 30 teclas)
 */
(function () {
  var resumo = [];
  function log(txt) {
    if (/^(abertura|DOM)/.test(txt)) resumo.push(txt);
    try { if (window.SaimoDiagnostico) SaimoDiagnostico.logEvento('perf', txt); } catch (e) {}
  }
  function nos() { return document.getElementsByTagName('*').length; }
  var t0 = (window.performance && performance.timing) ? performance.timing.navigationStart : (window._saimoT0 || Date.now());

  window.addEventListener('load', function () {
    var tLoad = Date.now() - t0;
    var scripts = document.getElementsByTagName('script').length;
    var bytes = '';
    try {
      var rs = performance.getEntriesByType('resource'), js = 0, css = 0;
      for (var i = 0; i < rs.length; i++) {
        var n = rs[i].name.split('?')[0], b = rs[i].encodedBodySize || rs[i].transferSize || 0;
        if (/\.js$/.test(n)) js += b; else if (/\.css$/.test(n)) css += b;
      }
      bytes = ', JS ' + Math.round(js / 1024) + ' KB, CSS ' + Math.round(css / 1024) + ' KB';
    } catch (e) {}
    log('abertura: load em ' + tLoad + 'ms, ' + scripts + ' scripts' + bytes + ', ' + nos() + ' nos DOM' + (window.SAIMO_BETA ? ' [beta]' : ''));
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        log('abertura: 1o quadro apos load em ' + (Date.now() - t0) + 'ms');
      });
    });
    setTimeout(function () { log('DOM apos 5s: ' + nos() + ' nos'); }, 5000);
  });

  /* O buffer do log guarda so 40 eventos: reemite a abertura depois que a poeira baixa. */
  [30000, 70000].forEach(function (ms) {
    setTimeout(function () {
      try { if (window.SaimoDiagnostico) SaimoDiagnostico.logEvento('perf', 'RESUMO ' + resumo.join(' | ')); } catch (e) {}
    }, ms);
  });

  var amostras = [], pend = 0;
  document.addEventListener('keydown', function () {
    if (amostras.length >= 30 || pend) return;
    pend = Date.now();
    setTimeout(function () {
      requestAnimationFrame(function () {
        amostras.push(Date.now() - pend);
        pend = 0;
        if (amostras.length === 30) {
          var o = amostras.slice().sort(function (a, b) { return a - b; });
          var soma = 0; for (var i = 0; i < o.length; i++) soma += o[i];
          log('resposta a tecla (30 amostras): media ' + Math.round(soma / 30) + 'ms, p95 ' + o[28] + 'ms, pior ' + o[29] + 'ms');
        }
      });
    }, 0);
  }, true);
})();
