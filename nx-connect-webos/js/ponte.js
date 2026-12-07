/**
 * SaimoPonte — liga o Saimo ao celular (Controle-LG) pela rede local.
 *
 * O celular abre um servidor WebSocket (a TV não consegue ser servidor) e
 * manda o endereço numa ordem de launch: { acao: "ponte", url, token }.
 * O Saimo conecta, manda o estado do que está tocando e executa as ordens
 * que chegam. Sem internet, sem nuvem. ES5 (Chromium 38).
 *
 * Mensagens (JSON, uma por frame):
 *   Saimo → celular   {t:"hello", token, app, v}        primeiro frame
 *                     {t:"estado", e:{...}}             quando muda
 *                     {t:"res", id, ok, dados|erro}     resposta a "req"
 *   celular → Saimo   {t:"ok"}                          hello aceito
 *                     {t:"ordem", ordem:{acao,...}}     mesmas ordens do launch
 *                     {t:"req", id, q, args}            pergunta (ver responder)
 *                     {t:"pedir"}                       manda o estado já
 *                     {t:"bye"}                         encerra, sem reconectar
 */
var SaimoPonte = (function () {
  "use strict";

  var ws = null;
  var url = "";
  var token = "";
  var ativo = false;
  var logado = false;
  var tentativas = 0;
  var MAX_TENTATIVAS = 20;
  var timerReconectar = 0;
  var timerEstado = 0;
  var ultimoEstado = "";
  var provedorEstado = null;
  var executor = null;
  var respondedores = {};

  function log(msg) {
    try {
      if (window.SaimoDiagnostico) SaimoDiagnostico.logEvento("ponte", msg);
    } catch (e) {}
  }

  /* Só aceita endereço da rede local: o launch vem da LAN, mas não custa
     travar contra um alvo de fora. */
  function urlLocalValida(u) {
    var m = /^ws:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{2,5})(\/[A-Za-z0-9_\-\/]*)?$/.exec(String(u || ""));
    if (!m) return false;
    var a = parseInt(m[1], 10);
    var b = parseInt(m[2], 10);
    if (a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    return false;
  }

  function enviar(obj) {
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  }

  function lerEstado() {
    try {
      return provedorEstado ? provedorEstado() || {} : {};
    } catch (e) {
      return {};
    }
  }

  function empurrarEstado(forcar) {
    if (!logado) return;
    var e = lerEstado();
    var j = JSON.stringify(e);
    if (!forcar && j === ultimoEstado) return;
    ultimoEstado = j;
    enviar({ t: "estado", e: e });
  }

  function pararTimers() {
    if (timerEstado) {
      clearInterval(timerEstado);
      timerEstado = 0;
    }
    if (timerReconectar) {
      clearTimeout(timerReconectar);
      timerReconectar = 0;
    }
  }

  function fechar() {
    logado = false;
    ultimoEstado = "";
    if (timerEstado) {
      clearInterval(timerEstado);
      timerEstado = 0;
    }
    if (ws) {
      var antigo = ws;
      ws = null;
      antigo.onopen = antigo.onmessage = antigo.onclose = antigo.onerror = null;
      try {
        antigo.close();
      } catch (e) {}
    }
  }

  function agendarReconexao() {
    if (!ativo || timerReconectar) return;
    if (tentativas >= MAX_TENTATIVAS) {
      log("desistiu após " + tentativas + " tentativas");
      ativo = false;
      return;
    }
    var espera = Math.min(15000, 1500 * Math.pow(2, Math.min(tentativas, 4)));
    tentativas += 1;
    timerReconectar = setTimeout(function () {
      timerReconectar = 0;
      abrir();
    }, espera);
  }

  function aoMensagem(texto) {
    var m;
    try {
      m = JSON.parse(texto);
    } catch (e) {
      return;
    }
    if (!m || typeof m.t !== "string") return;
    if (m.t === "ok") {
      logado = true;
      tentativas = 0;
      log("conectada");
      empurrarEstado(true);
      if (!timerEstado) {
        timerEstado = setInterval(function () {
          empurrarEstado(false);
        }, 1000);
      }
    } else if (!logado) {
      return;
    } else if (m.t === "ordem" && m.ordem && executor) {
      try {
        executor(m.ordem);
      } catch (e) {
        log("ordem falhou: " + ((e && e.message) || ""));
      }
    } else if (m.t === "pedir") {
      empurrarEstado(true);
    } else if (m.t === "req") {
      responderReq(m);
    } else if (m.t === "bye") {
      log("encerrada pelo celular");
      SaimoPonte.desconectar();
    }
  }

  function responderReq(m) {
    var fn = respondedores[m.q];
    if (!fn) {
      enviar({ t: "res", id: m.id, ok: false, erro: "desconhecida" });
      return;
    }
    var respondeu = false;
    function cb(erro, dados) {
      if (respondeu) return;
      respondeu = true;
      if (erro) enviar({ t: "res", id: m.id, ok: false, erro: String(erro) });
      else enviar({ t: "res", id: m.id, ok: true, dados: dados });
    }
    try {
      fn(m.args || {}, cb);
    } catch (e) {
      cb((e && e.message) || "erro");
    }
    /* Resposta que nunca vem não pode deixar o celular esperando. */
    setTimeout(function () {
      cb("tempo esgotado");
    }, 12000);
  }

  function abrir() {
    if (!ativo || !url || typeof WebSocket === "undefined") return;
    fechar();
    try {
      ws = new WebSocket(url);
    } catch (e) {
      ws = null;
      agendarReconexao();
      return;
    }
    var este = ws;
    este.onopen = function () {
      if (este !== ws) return;
      enviar({ t: "hello", token: token, app: "saimo", v: window.SAIMO_VERSAO || "" });
    };
    este.onmessage = function (ev) {
      if (este !== ws) return;
      aoMensagem(ev && ev.data);
    };
    este.onclose = function () {
      if (este !== ws) return;
      var estavaLogado = logado;
      fechar();
      if (estavaLogado) log("caiu, tentando de novo");
      agendarReconexao();
    };
    este.onerror = function () {};
  }

  return {
    urlLocalValida: urlLocalValida,

    /** Quem monta o estado (app.js). Devolve um objeto simples. */
    definirEstado: function (fn) {
      provedorEstado = fn;
    },

    /** Quem executa as ordens que chegam (app.js). */
    definirExecutor: function (fn) {
      executor = fn;
    },

    /** Registra uma pergunta: fn(args, cb(erro, dados)). */
    responder: function (nome, fn) {
      respondedores[nome] = fn;
    },

    conectar: function (novaUrl, novoToken) {
      if (!urlLocalValida(novaUrl) || !novoToken) {
        log("endereço recusado");
        return false;
      }
      /* Mesma ponte já de pé: não derruba. */
      if (ativo && ws && url === novaUrl && token === String(novoToken) && (ws.readyState === 0 || ws.readyState === 1)) {
        return true;
      }
      pararTimers();
      url = novaUrl;
      token = String(novoToken);
      ativo = true;
      tentativas = 0;
      abrir();
      return true;
    },

    desconectar: function () {
      ativo = false;
      pararTimers();
      fechar();
    },

    conectada: function () {
      return !!(ws && logado);
    },

    /** Para quando o app muda de tela sem esperar o próximo ciclo. */
    avisarMudanca: function () {
      empurrarEstado(false);
    }
  };
})();

if (typeof window !== "undefined") window.SaimoPonte = SaimoPonte;
