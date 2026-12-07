"use strict";

/**
 * Rádio do NX Connect: estilos, estações com falha, recentes e última rádio.
 * Tudo em localStorage; ES5 (Chromium 38 da TV).
 */
var SaimoRadio = (function () {
  var K_FALHAS = "nx_radio_falhas";
  var K_REC = "nx_radio_recentes";
  var K_ULT = "nx_radio_ultima";
  var SETE_DIAS = 7 * 24 * 3600 * 1000;
  var MAX_REC = 20;

  function ler(k, padrao) {
    try {
      var v = JSON.parse(localStorage.getItem(k) || "null");
      return v == null ? padrao : v;
    } catch (e) {
      return padrao;
    }
  }
  function gravar(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }
  function fold(s) {
    var t = String(s || "").toLowerCase();
    try {
      t = t.normalize("NFD").replace(/[̀-ͯ]/g, "");
    } catch (e) {}
    return t;
  }

  /* Estilo pelo nome da estação (as palavras mais comuns na lista). */
  var ESTILOS = [
    ["Sertanejo", /sertanej|modao|universitari|agro|raiz/],
    ["Gospel", /gospel|evangel|crista|cristao|aleluia|maranata|louvor|adorac|\bfe\b|deus|jesus|biblia/],
    ["Notícias", /news|noticia|cbn|jovem pan|bandnews|bandeirantes|jornal|reporter/],
    ["Rock", /rock|metal|alternativ|punk/],
    ["Pagode e Samba", /pagode|samba|swing|partido/],
    ["Forró", /forro|nordest|piseiro|xote|sao joao/],
    ["MPB e Clássicas", /mpb|classic|jazz|blues|bossa|instrumental|erudit/],
    ["Anos 80 90", /flashback|anos \d|anos dourados|retro|oldies|saudade|80s|90s|70s/],
    ["Dance", /dance|eletron|house|techno|club|trance|\bedm\b|balada/],
    ["Pop e Hits", /hits|pop\b|top|mix|energia|jovem|transamerica|antena 1|alpha|nova|kiss|mega/],
    ["Esportes", /esporte|sport|futebol|gol\b/],
    ["Cultura", /cultura|educativ|universidade|publica|nacional/]
  ];
  function estilo(nome) {
    var n = fold(nome);
    for (var i = 0; i < ESTILOS.length; i++) {
      if (ESTILOS[i][1].test(n)) return ESTILOS[i][0];
    }
    return "Outras";
  }

  /* Estações que falharam 2 vezes seguidas ficam escondidas por 7 dias. */
  function falhas() {
    return ler(K_FALHAS, {});
  }
  function falhou(r) {
    if (!r || !r.url) return 0;
    var f = falhas();
    var e = f[r.url] || { n: 0, ts: 0 };
    if (Date.now() - e.ts > SETE_DIAS) e.n = 0;
    e.n++;
    e.ts = Date.now();
    f[r.url] = e;
    gravar(K_FALHAS, f);
    return e.n;
  }
  function funcionou(r) {
    if (!r || !r.url) return;
    var f = falhas();
    if (f[r.url]) {
      delete f[r.url];
      gravar(K_FALHAS, f);
    }
  }
  function morta(r) {
    var e = falhas()[r && r.url];
    return !!(e && e.n >= 2 && Date.now() - e.ts < SETE_DIAS);
  }
  function vivas(lista) {
    var f = falhas();
    var agora = Date.now();
    return (lista || []).filter(function (r) {
      var e = f[r.url];
      return !(e && e.n >= 2 && agora - e.ts < SETE_DIAS);
    });
  }
  function limparFalhas() {
    gravar(K_FALHAS, {});
  }

  /* Recentes e última rádio (por nome). */
  function tocou(r) {
    if (!r || !r.name) return;
    var lista = ler(K_REC, []).filter(function (n) {
      return n !== r.name;
    });
    lista.unshift(r.name);
    gravar(K_REC, lista.slice(0, MAX_REC));
    gravar(K_ULT, { name: r.name, url: r.url });
  }
  function porNome(lista, nome) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].name === nome) return lista[i];
    }
    return null;
  }
  function recentes(lista) {
    var out = [];
    ler(K_REC, []).forEach(function (n) {
      var r = porNome(lista, n);
      if (r) out.push(r);
    });
    return out;
  }
  function ultima(lista) {
    var u = ler(K_ULT, null);
    return u ? porNome(lista, u.name) : null;
  }

  /* Abas da tela de rádios: Favoritas, Recentes, Todas e os estilos com 3+ estações. */
  function abas(lista, ehFavorita) {
    var contagem = {};
    var temFav = false;
    lista.forEach(function (r) {
      var s = estilo(r.name);
      contagem[s] = (contagem[s] || 0) + 1;
      if (ehFavorita && ehFavorita(r)) temFav = true;
    });
    var out = [];
    if (temFav) out.push("Favoritas");
    if (recentes(lista).length) out.push("Recentes");
    out.push("Todas");
    ESTILOS.forEach(function (e) {
      if (contagem[e[0]] >= 3) out.push(e[0]);
    });
    if (contagem["Outras"] >= 3) out.push("Outras");
    return out;
  }
  function daAba(lista, aba, ehFavorita) {
    if (aba === "Todas" || !aba) return lista;
    if (aba === "Favoritas") return lista.filter(function (r) {
      return ehFavorita && ehFavorita(r);
    });
    if (aba === "Recentes") return recentes(lista);
    return lista.filter(function (r) {
      return estilo(r.name) === aba;
    });
  }

  return {
    estilo: estilo,
    falhou: falhou,
    funcionou: funcionou,
    morta: morta,
    vivas: vivas,
    limparFalhas: limparFalhas,
    tocou: tocou,
    recentes: recentes,
    ultima: ultima,
    abas: abas,
    daAba: daAba
  };
})();
window.SaimoRadio = SaimoRadio;
