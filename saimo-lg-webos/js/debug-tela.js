/**
 * DEBUG-Tela (build de diagnóstico): log fixo no canto da TV desde o boot.
 * Mostra o sistema detectado, o rabo dos eventos do app e qualquer erro de
 * JS/recurso ao vivo. Tecla 0 esconde/mostra. Não vai no build normal.
 * ES5 puro para o Chromium 38 do webOS 3.
 */
(function () {
  var MAX_LINHAS = 16;
  var visivel = true;
  var caixa = document.createElement("div");
  caixa.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;" +
    "background:rgba(0,0,0,0.82);color:#9fe870;font:16px/1.35 monospace;" +
    "padding:10px 14px;border-radius:0 0 10px 0;max-width:96vw;" +
    "white-space:pre-wrap;word-break:break-all;pointer-events:none;";
  var linhas = [];

  function agora() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }

  var corpo = document.createElement("div");
  function pinta() {
    if (!visivel) { caixa.style.display = "none"; return; }
    caixa.style.display = "block";
    corpo.textContent = linhas.join("\n");
  }

  function log(txt, erro) {
    txt = String(txt).slice(0, 300);
    /* dedupe: mesmo texto há menos de 1,5 s não repete (console + evento duplicam). */
    var agoraMs = Date.now();
    if (log._ult && log._ult.txt === txt && agoraMs - log._ult.ms < 1500) return;
    log._ult = { txt: txt, ms: agoraMs };
    linhas.push((erro ? "!! " : "") + agora() + " " + txt);
    while (linhas.length > MAX_LINHAS) linhas.shift();
    pinta();
  }

  window.__saimoDebugLog = log;

  function escreve(doc) {
    if (!doc.body) { setTimeout(function () { escreve(doc); }, 50); return; }
    doc.body.appendChild(caixa);
    pinta();
  }
  escreve(document);

  /* Cabeçalho fixo (elemento próprio, não rola com o log). */
  var titulo = document.createElement("div");
  titulo.style.cssText = "color:#fff;font-weight:bold;margin-bottom:4px;";
  caixa.appendChild(titulo);
  caixa.appendChild(corpo);
  function cabecalho() {
    var v = window.SAIMO_VERSAO || "?";
    var linha = "SAIMO DEBUG v" + v;
    try {
      if (window.SaimoDiagnostico && SaimoDiagnostico.detectarWebOS) {
        var d = SaimoDiagnostico.detectarWebOS();
        linha += " · " + (d.sistema || "?") + " · Chr " + (d.chromium || "?") + (d.webos ? " · webOS" : " · não-webOS");
      }
    } catch (e) {}
    titulo.textContent = linha;
  }
  cabecalho();
  setTimeout(cabecalho, 3000); // pega a versão se o script carregou depois

  /* Erros de execução — o principal: exceção que quebra a home aparece aqui. */
  window.onerror = function (msg, src, linhaN, col) {
    var curto = String(src || "").split("/").pop();
    log("ERRO " + msg + " @" + curto + ":" + linhaN + (col ? ":" + col : ""), true);
  };
  if (typeof window.addEventListener === "function") {
    window.addEventListener("unhandledrejection", function (e) {
      log("PROMISE " + ((e && e.reason) || "?"), true);
    });
    /* Recursos que falharam ao carregar (script/css/img). */
    document.addEventListener("error", function (e) {
      var alvo = e && e.target;
      if (!alvo || !alvo.tagName) return;
      var t = String(alvo.tagName).toLowerCase();
      if (t === "img" || t === "video") return; // capa falhando é ruído
      log("FALHOU <" + t + "> " + String(alvo.src || alvo.href || "?").split("/").pop(), true);
    }, true);
  }

  /* Espia o console do app ([Saimo] ...) e os eventos do diagnóstico. */
  ["log", "warn", "error"].forEach(function (metodo) {
    var original = console[metodo];
    if (typeof original !== "function") return;
    console[metodo] = function () {
      try { original.apply(console, arguments); } catch (e) {}
      var args = Array.prototype.slice.call(arguments);
      var txt = args.map(function (a) {
        return typeof a === "string" ? a : typeof a === "object" && a !== null ? JSON.stringify(a).slice(0, 120) : String(a);
      }).join(" ");
      if (/\[Saimo\]|ERRO|erro/i.test(txt)) log(txt);
    };
  });

  function espiaDiag() {
    if (!window.SaimoDiagnostico || !SaimoDiagnostico.logEvento || SaimoDiagnostico.__debugEspiado) { setTimeout(espiaDiag, 500); return; }
    var orig = SaimoDiagnostico.logEvento;
    SaimoDiagnostico.logEvento = function (tipo, detalhe) {
      log("· " + tipo + " " + String(detalhe || "").slice(0, 110));
      return orig.apply(SaimoDiagnostico, arguments);
    };
    SaimoDiagnostico.__debugEspiado = true;
  }
  espiaDiag();

  /* Tecla 0 esconde/mostra o log. */
  document.addEventListener("keydown", function (e) {
    if ((e && e.key === "0") || (e && e.keyCode === 48)) {
      visivel = !visivel;
      pinta();
    }
  }, true);

  /* ===== Envio remoto: o código aparece no cabeçalho e o log sobe para
     nx-conexao.pages.dev/v1/diag — leia em nx-conexao.pages.dev/log ===== */
  var ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var idLog = "";
  for (var i = 0; i < 6; i++) idLog += ABC.charAt(Math.floor(Math.random() * ABC.length));
  window.__saimoDebugID = idLog;

  function tituloComId() {
    var base = titulo.textContent || "";
    titulo.textContent = base + (base ? " " : "") + "· LOG " + idLog;
  }

  function subirLogRemoto() {
    try {
      var sistema = "";
      try {
        if (window.SaimoDiagnostico && SaimoDiagnostico.detectarWebOS) {
          var d = SaimoDiagnostico.detectarWebOS();
          sistema = (d.sistema || "?") + " · Chr " + (d.chromium || "?") + (d.webos ? " · webOS" : "");
        }
      } catch (eS) {}
      var x = new XMLHttpRequest();
      x.open("POST", "https://nx-conexao.pages.dev/v1/diag/enviar", true);
      x.setRequestHeader("Content-Type", "application/json");
      x.onload = function () { titulo.textContent = (titulo.textContent.split(" · LOG")[0]) + " · LOG " + idLog + " ✓"; };
      x.onerror = function () { titulo.textContent = (titulo.textContent.split(" · LOG")[0]) + " · LOG " + idLog + " ✗"; };
      x.send(JSON.stringify({
        tv: idLog,
        versao: "debug " + (window.SAIMO_VERSAO || "?"),
        sistema: sistema || "detectando…",
        memoria: window.SaimoDiagnostico && SaimoDiagnostico.memoriaMB ? String(SaimoDiagnostico.memoriaMB()) + " MB" : "",
        linhas: linhas.slice(-30)
      }));
    } catch (eR) {}
  }
  setInterval(subirLogRemoto, 10000);
  setTimeout(subirLogRemoto, 4000);
  setTimeout(tituloComId, 3100); // após o cabeçalho pegar o sistema

  log("debug-tela ativo — tecla 0 alterna · LOG " + idLog);
})();
