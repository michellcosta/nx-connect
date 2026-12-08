/* Tema "nx2" (visual novo, estilo Google TV) - so no Beta.
 * Desenha por cima da home classica (que continua funcionando por baixo,
 * escondida) usando os dados dela via window.NX2Bridge (definido no app.js).
 * Regras de desempenho: anima so transform/opacity; fileiras virtualizadas
 * (so ~vis+5 cartoes no DOM por fileira, elementos reaproveitados); fileira
 * rola por translate3d, nunca por scrollIntoView. ES5 (build valida). */
(function () {
  var ICONES = {
    house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    tv: '<path d="m17 2-5 5-5-5"/><rect width="20" height="15" x="2" y="7" rx="2"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    film: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>',
    bookmark: '<path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/>',
    radio: '<path d="M16.247 7.761a6 6 0 0 1 0 8.478"/><path d="M19.075 4.933a10 10 0 0 1 0 14.134"/><path d="M4.925 19.067a10 10 0 0 1 0-14.134"/><path d="M7.753 16.239a6 6 0 0 1 0-8.478"/><circle cx="12" cy="12" r="2"/>',
    settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
    play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    minus: '<path d="M5 12h14"/>',
    pause: '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
    timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>'
  };
  function ic(nome, cls) {
    return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24"><use href="#n2-' + nome + '"/></svg>';
  }
  var MENU = [
    ['search', 'Buscar', 'buscar'], ['house', 'Início', 'home'], ['tv', 'Ao vivo', 'aovivo'],
    ['trophy', 'Jogos', 'jogos'], ['film', 'On Demand', 'ondemand'], ['bookmark', 'Favoritos', 'favoritos'],
    ['radio', 'Rádios', 'radios'], ['settings', 'Ajustes', 'ajustes']
  ];
  var TIPOS = {
    poster: { w: 230, h: 345, step: 252, alt: 467 },
    wide: { w: 360, h: 203, step: 382, alt: 325 },
    ch: { w: 240, h: 240, step: 262, alt: 362 },
    chw: { w: 520, h: 244, step: 542, alt: 366 },
    jg: { w: 520, h: 262, step: 542, alt: 384 },
    cat: { w: 360, h: 203, step: 382, alt: 325 }
  };
  var TOPO_LINHAS = 640;
  var epgCache = {};
  var LARG_UTIL = 1750;

  var B = function () { return window.NX2Bridge; };
  var artEl = null;
  var nowEl = null, menuEl = null, toastEl = null, tabsEl = null, raiz = null, railEl, rowsEl, heroEl, artEl, bgA, bgB, tagEl, titleEl, metaEl, descEl, dotsEl, clockEl, btnEls = [], proxEl, logoEl, hprogEl;
  var S = { semAssistir: false, heroRow: '', heroCanal: false, heroProx: null, zona: 'hero', btn: 0, r: 0, mi: 1, rail: false, linhas: [], pronto: false, ty: 0, modo: 'home', odAba: 'tudo', odI: 0 };
  var heroItem = null, heroLista = [], heroIdx = 0, heroUrl = '', camadaA = true;
  var DIN = ['Favoritos', 'Ao vivo agora', 'Da sua lista', 'Favoritas', 'Recentes'], sigBase = '';
  var tmHero = 0, tmRot = 0, tmAtual = 0, tmRelogio = 0, sig = '';

  /* Beta com visual novo: esconde a home clássica desde o início (evita ela aparecer e depois trocar). */
  try {
    if (window.SAIMO_BETA && window.SaimoAjustes && SaimoAjustes.get('visual') !== 'classico') {
      document.documentElement.className += ' nx2-boot';
      setTimeout(function () { document.documentElement.className = document.documentElement.className.replace(/\s*nx2-boot/g, ''); }, 15000);
    }
  } catch (eBoot) {}

  function ligado() {
    return !!(window.SAIMO_BETA && B() && B().visual());
  }
  function ativo() {
    return S.pronto && ligado() && raiz && raiz.parentNode && raiz.parentNode.className.indexOf('nx2-on') !== -1 && B().ativo();
  }
  function leve() {
    return window.SaimoPerf && SaimoPerf.nivel() === 'leve';
  }

  /* ---------- construcao ---------- */
  function montar() {
    if (raiz) return true;
    var tela = document.getElementById('screen-home');
    if (!tela) return false;
    var sprite = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>';
    for (var k in ICONES) if (ICONES.hasOwnProperty(k)) sprite += '<symbol id="n2-' + k + '" viewBox="0 0 24 24">' + ICONES[k] + '</symbol>';
    sprite += '</defs></svg>';
    raiz = document.createElement('div');
    raiz.id = 'nx2';
    raiz.innerHTML = sprite +
      '<div class="n2-art"><div class="n2-bg" id="n2-bga"></div><div class="n2-bg" id="n2-bgb"></div></div>' +
      '<div class="n2-shade"></div>' +
      '<div class="n2-clock" id="n2-clock"></div><div class="n2-np" id="n2-np"></div><div class="n2-tabs" id="n2-tabs"></div>' +
      '<section class="n2-hero" id="n2-hero"><div class="n2-tag" id="n2-tag"></div><h1 class="n2-title" id="n2-title"></h1>' +
      '<div class="n2-meta" id="n2-meta"></div><p class="n2-desc" id="n2-desc"></p><div class="n2-hprog" id="n2-hprog" style="display:none"></div><div class="n2-prox" id="n2-prox"></div>' +
      '<div class="n2-btns"><div class="n2-btn p" id="n2-b0">' + ic('play', 'fill') + 'Assistir</div>' +
      '<div class="n2-btn" id="n2-b1">' + ic('plus') + 'Minha lista</div><div class="n2-btn" id="n2-b2" style="display:none">' + ic('tv') + 'Guia</div><div class="n2-btn" id="n2-b3" style="display:none">' + ic('plus') + 'Lembrar</div><div class="n2-dots" id="n2-dots"></div></div><div class="n2-chlogo" id="n2-chlogo"></div></section>' +
      '<div class="n2-rows" id="n2-rows"></div><nav class="n2-rail" id="n2-rail"></nav>' +
      '<div class="n2-menu" id="n2-menu"></div><div class="n2-toast" id="n2-toast"></div>';
    tela.insertBefore(raiz, tela.firstChild);
    rowsEl = document.getElementById('n2-rows');
    heroEl = document.getElementById('n2-hero');
    bgA = document.getElementById('n2-bga');
    bgB = document.getElementById('n2-bgb');
    tagEl = document.getElementById('n2-tag');
    titleEl = document.getElementById('n2-title');
    metaEl = document.getElementById('n2-meta');
    descEl = document.getElementById('n2-desc');
    dotsEl = document.getElementById('n2-dots');
    clockEl = document.getElementById('n2-clock');
    nowEl = document.getElementById('n2-np');
    tabsEl = document.getElementById('n2-tabs');
    menuEl = document.getElementById('n2-menu');
    toastEl = document.getElementById('n2-toast');
    btnEls = [document.getElementById('n2-b0'), document.getElementById('n2-b1'), document.getElementById('n2-b2'), document.getElementById('n2-b3')];
    proxEl = document.getElementById('n2-prox');
    hprogEl = document.getElementById('n2-hprog');
    logoEl = document.getElementById('n2-chlogo');
    railEl = document.getElementById('n2-rail');
    var i, it;
    for (i = 0; i < MENU.length; i++) {
      it = document.createElement('div');
      it.className = 'n2-ri' + (MENU[i][2] === 'home' ? ' on' : '');
      it.innerHTML = ic(MENU[i][0]) + '<span>' + MENU[i][1] + '</span>';
      railEl.appendChild(it);
    }
    relogio();
    tmRelogio = setInterval(relogio, 30000);
    escala();
    window.addEventListener('resize', escala);
    return true;
  }
  /* Responsivo: o app e um canvas 1920x1080 reduzido para caber (app.js). Em telas pequenas
     o texto encolhe junto, entao aumenta a fonte (--tx, ate 1,25x) para continuar legivel. */
  function escala() {
    if (!raiz) return;
    var k = Math.min(1, window.innerWidth / 1920, window.innerHeight / 1080);
    var tx = k < 1 ? Math.min(1.25, Math.pow(1 / k, 0.7)) : 1;
    raiz.style.setProperty('--tx', String(Math.round(tx * 100) / 100));
    if (heroItem && descEl) ajustarSinopse();
  }
  function relogio() {
    if (!clockEl) return;
    var d = new Date();
    clockEl.textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  /* ---------- fileiras virtualizadas ---------- */
  function tipoDe(linha) {
    if (linha.cat) return 'cat';
    if (linha.radio) return 'ch';
    if (linha.jogo) return 'jg';
    if (linha.live) return 'chw';
    if (linha.wide) return 'wide';
    return 'poster';
  }
  function criarLinha(model, ri) {
    var t = TIPOS[model.tipo];
    var el = document.createElement('div');
    el.className = 'n2-row';
    el.innerHTML = '<div class="n2-rt"></div><div class="n2-win"><div class="n2-strip"></div></div>';
    el.firstChild.textContent = model.titulo;
    var strip = el.querySelector('.n2-strip');
    var vis = Math.max(2, Math.floor(LARG_UTIL / t.step));
    var pool = [];
    var tam = vis + 6;
    for (var i = 0; i < tam; i++) {
      var slot = document.createElement('div');
      slot.className = 'n2-slot';
      slot._i = -1;
      slot.style.display = 'none';
      var card = document.createElement('div');
      card.className = 'n2-card ' + model.tipo;
      card.style.width = t.w + 'px';
      card.style.height = t.h + 'px';
      slot.appendChild(card);
      strip.appendChild(slot);
      pool.push(slot);
    }
    model.el = el; model.strip = strip; model.pool = pool; model.vis = vis; model.t = t; model.ri = ri;
    model.idx = 0; model.off = 0; model.focado = null; model.cheia = false;
    rowsEl.appendChild(el);
  }
  function preencherSlot(model, slot, i) {
    var item = model.items[i];
    var card = slot.firstChild;
    card.innerHTML = '';
    slot._i = i;
    if (!item) return;
    var nome = B().nome(item) || item.name || '';
    if (model.tipo === 'chw') { preencherCanalLargo(model, slot, i, card, item, nome); return; }
    if (model.tipo === 'jg') { preencherJogo(card, item); return; }
    if (model.tipo === 'cat') { preencherCategoria(card, item); return; }
    var url = item.logo && model.tipo === 'ch' ? item.logo : (model.tipo === 'wide' ? (item.fundo || item.posterUrl || item.logo) : (item.posterUrl || item.logo)) || '';
    if (url) {
      url = B().capa(url);
      var img = document.createElement('img');
      img.alt = '';
      if (item.type === 'radio') img.onerror = function () { if (img.parentNode) img.parentNode.replaceChild(phRadio(nome), img); };
      img.src = url;
      card.appendChild(img);
    } else {
      var ph;
      if (item.type === 'radio') ph = phRadio(nome);
      else {
        ph = document.createElement('div');
        ph.className = 'n2-ph';
        ph.textContent = (nome || '?').charAt(0).toUpperCase();
      }
      card.appendChild(ph);
    }
    if (item.type === 'channel' && model.tipo !== 'ch') card.className = 'n2-card ' + model.tipo + ' logo' + (card.className.indexOf(' f') !== -1 ? ' f' : '');
    else card.className = 'n2-card ' + model.tipo + (card.className.indexOf(' f') !== -1 ? ' f' : '');
    var cap = document.createElement('div');
    cap.className = 'n2-cap';
    var nm = document.createElement('div');
    nm.className = 'n2-nm';
    nm.textContent = nome;
    cap.appendChild(nm);
    var sub = document.createElement('div');
    sub.className = 'n2-sub';
    cap.appendChild(sub);
    card.appendChild(cap);
    if (item.type !== 'cat') estrelaNoCartao(card, item);
    var ehRadio = item.type === 'radio';
    var ehCanal = !ehRadio && (model.tipo === 'ch' || item.type === 'channel');
    var barra = null;
    if (ehCanal) {
      var lv = document.createElement('span');
      lv.className = 'n2-live';
      lv.textContent = 'AO VIVO';
      card.appendChild(lv);
      barra = document.createElement('div');
      barra.className = 'n2-prog';
      barra.innerHTML = '<i style="width:0"></i>';
      card.appendChild(barra);
      sub.textContent = 'Ao vivo';
      programaDoCanal(item, sub, barra, slot, i, nm);
    } else if (ehRadio) {
      sub.textContent = item.estilo || 'Rádio';
      var es = B().radioEstado(item);
      if (es) {
        var no = document.createElement('span');
        no.className = 'n2-live ar';
        no.textContent = es === 'pausada' ? 'PAUSADA' : 'NO AR';
        card.appendChild(no);
      }
    } else {
      var pct = B().progresso(item);
      var ct = pct > 0 ? B().continuar(item) : null;
      if (ct) {
        sub.textContent = (ct.temp ? 'T' + ct.temp + ' · E' + ct.ep + ' · ' : '') + 'restam ' + minutos(ct.resta);
      } else sub.textContent = pct > 0 ? pct + '% assistido' : (item.type === 'series' ? 'Série' : (item.year ? 'Filme · ' + item.year : (item.type === 'movie' ? 'Filme' : '')));
      if (pct > 0) {
        barra = document.createElement('div');
        barra.className = 'n2-prog';
        barra.innerHTML = '<i style="width:' + pct + '%"></i>';
        card.appendChild(barra);
      }
    }
  }
  /* Programa no ar + barra de progresso dos canais (EPG ja carregado pela home classica). */
  /* Cartao de jogo: estado, escudos e placar (ou horario), canal. */
  /* Cartao de categoria do On Demand: mosaico de capas, nome e total de titulos. */
  function preencherCategoria(card, item) {
    card.className = 'n2-card cat' + (card.className.indexOf(' f') !== -1 ? ' f' : '');
    var mo = document.createElement('div');
    mo.className = 'n2-cm';
    var capas = item.capas || [];
    for (var i = 0; i < capas.length; i++) {
      var im = document.createElement('img');
      im.alt = '';
      im.src = B().capa(capas[i]);
      mo.appendChild(im);
    }
    card.appendChild(mo);
    var cap = document.createElement('div');
    cap.className = 'n2-cap';
    cap.innerHTML = '<div class="n2-nm"></div><div class="n2-sub"></div>';
    cap.firstChild.textContent = item.title;
    cap.lastChild.textContent = item.count ? item.count.toLocaleString('pt-BR') + ' títulos' : 'Ver tudo';
    card.appendChild(cap);
  }
  function preencherJogo(card, item) {
    card.className = 'n2-card jg' + (card.className.indexOf(' f') !== -1 ? ' f' : '');
    var inf = B().jogoInfo(item);
    var top = document.createElement('div');
    top.className = 'n2-jt';
    var bd = document.createElement('span');
    bd.className = 'n2-jb' + (inf.vivo ? ' vivo' : (inf.fim ? ' fim' : ' breve'));
    bd.textContent = inf.vivo ? 'AO VIVO' : (inf.fim ? 'ENCERRADO' : (inf.futuro ? 'EM BREVE' : inf.quando));
    top.appendChild(bd);
    var tm = document.createElement('span');
    tm.className = 'n2-jtm';
    tm.textContent = inf.vivo ? inf.tempo : (inf.futuro ? inf.hora : '');
    top.appendChild(tm);
    var lg = document.createElement('span');
    lg.className = 'n2-jl';
    lg.textContent = inf.liga;
    top.appendChild(lg);
    card.appendChild(top);
    var mid = document.createElement('div');
    mid.className = 'n2-jm';
    var lado = function (nome, logo) {
      var t = document.createElement('div');
      t.className = 'n2-jx';
      var cr = document.createElement('div');
      cr.className = 'n2-js';
      cr.appendChild(B().escudo(nome, logo));
      t.appendChild(cr);
      var nm = document.createElement('div');
      nm.className = 'n2-jn';
      nm.textContent = nome || '';
      t.appendChild(nm);
      return t;
    };
    mid.appendChild(lado(item.casa, item.casaLogo));
    var ce = document.createElement('div');
    ce.className = 'n2-jp';
    if (!inf.futuro && inf.pc !== null && inf.pf !== null) ce.textContent = inf.pc + ' × ' + inf.pf;
    else ce.textContent = '×';
    mid.appendChild(ce);
    mid.appendChild(lado(item.fora, item.foraLogo));
    card.appendChild(mid);
    var cn = document.createElement('div');
    cn.className = 'n2-jc';
    cn.textContent = inf.canal ? '▶ ' + inf.canal : 'Sem canal na lista';
    card.appendChild(cn);
  }
  /* Cartao largo de canal (TV ao vivo): logo + nome do canal, programa, horario, a seguir e barra. */
  function preencherCanalLargo(model, slot, i, card, item, nome) {
    card.className = 'n2-card chw' + (card.className.indexOf(' f') !== -1 ? ' f' : '');
    var lg = document.createElement('div');
    lg.className = 'n2-lg';
    if (item.logo) {
      var img = document.createElement('img');
      img.alt = '';
      img.src = B().capa(item.logo);
      lg.appendChild(img);
    } else {
      lg.textContent = (nome || '?').charAt(0).toUpperCase();
    }
    card.appendChild(lg);
    var lv = document.createElement('span');
    lv.className = 'n2-live';
    lv.textContent = 'AO VIVO';
    card.appendChild(lv);
    var tx = document.createElement('div');
    tx.className = 'n2-tx';
    var el = [];
    var cls = ['n2-ch', 'n2-pg', 'n2-t2', 'n2-t3', 'n2-sy'];
    for (var k = 0; k < 5; k++) {
      var d = document.createElement('div');
      d.className = cls[k];
      tx.appendChild(d);
      el.push(d);
    }
    el[0].textContent = nome;
    el[1].textContent = 'Ao vivo';
    var ci = B().canalInfo(item) || {};
    if (ci.qual) el[0].textContent = nome + ' · ' + ci.qual;
    card.appendChild(tx);
    var barra = document.createElement('div');
    barra.className = 'n2-prog';
    barra.innerHTML = '<i style="width:0"></i>';
    card.appendChild(barra);
    estrelaNoCartao(card, item);
    var chave = item.name || item.title || '';
    var pintar = function (info) {
      if (slot._i !== i || !info) return;
      if (info.titulo) el[1].textContent = info.titulo;
      if (info.stop > info.start) {
        el[2].textContent = hhmm(info.start) + '–' + hhmm(info.stop) + ' · faltam ' + minutos(Math.max(60, (info.stop - Date.now()) / 1000));
        var p = Math.min(1, Math.max(0, (Date.now() - info.start) / (info.stop - info.start)));
        barra.firstChild.style.width = Math.round(p * 100) + '%';
      }
      var sg = info.seguintes || [], hs = '';
      for (var q = 0; q < sg.length && q < 3; q++) hs += '<div><i>' + hhmm(sg[q].start) + '</i> ' + esc(sg[q].titulo) + '</div>';
      el[4].innerHTML = hs;
      if (hs) card.setAttribute('data-sy', '1'); else card.removeAttribute('data-sy');
      el[3].textContent = info.prox && info.prox.titulo ? 'A seguir: ' + info.prox.titulo + (info.prox.start ? ' · ' + hhmm(info.prox.start) : '') : '';
    };
    var c = epgCache[chave];
    if (c && Date.now() - c.t < 60000) { pintar(c.info); return; }
    B().programa(item).then(function (info) {
      epgCache[chave] = { t: Date.now(), info: info };
      pintar(info);
    }).catch(function () {});
  }
  /* Cartao de canal: so o que esta passando, o que vem a seguir e a barra. O resto fica no destaque. */
  function pintarPrograma(info, sub, barra, nm) {
    if (!info) return;
    if (info.titulo) {
      nm.textContent = info.titulo;
      sub.textContent = info.prox && info.prox.titulo ? 'A seguir: ' + info.prox.titulo : 'Ao vivo';
    } else sub.textContent = 'Ao vivo';
    if (barra && info.stop > info.start) {
      var p = Math.min(1, Math.max(0, (Date.now() - info.start) / (info.stop - info.start)));
      barra.firstChild.style.width = Math.round(p * 100) + '%';
    }
  }
  function programaDoCanal(item, sub, barra, slot, i, nm) {
    var chave = item.name || item.title || '';
    var c = epgCache[chave];
    if (c && Date.now() - c.t < 60000) { pintarPrograma(c.info, sub, barra, nm); return; }
    B().programa(item).then(function (info) {
      epgCache[chave] = { t: Date.now(), info: info };
      if (slot._i === i) pintarPrograma(info, sub, barra, nm);
    }).catch(function () {});
  }
  function janela(model) {
    var n = model.items.length;
    var ini = Math.max(0, model.off - 2);
    var fim = Math.min(n - 1, model.off + model.vis + 2);
    var tam = model.pool.length;
    var k, slot, i;
    for (k = 0; k < tam; k++) {
      slot = model.pool[k];
      if (slot._i !== -1 && (slot._i < ini || slot._i > fim)) { slot._i = -1; slot.style.display = 'none'; }
    }
    for (i = ini; i <= fim; i++) {
      slot = model.pool[i % tam];
      if (slot._i !== i) preencherSlot(model, slot, i);
      slot.style.display = '';
      slot.style.transform = 'translate3d(' + (i * model.t.step) + 'px,0,0)';
    }
    model.strip.style.transform = 'translate3d(' + (-model.off * model.t.step) + 'px,0,0)';
    model.cheia = true;
  }
  function marcarFoco(model, ligar) {
    if (model.focado) { model.focado.classList.remove('f'); model.focado = null; }
    if (!ligar) return;
    var slot = model.pool[model.idx % model.pool.length];
    if (slot && slot._i === model.idx) { model.focado = slot.firstChild; model.focado.classList.add('f'); }
  }
  function rolar(model) {
    var n = model.items.length;
    if (model.idx < model.off) model.off = model.idx;
    else if (model.idx > model.off + model.vis - 2) model.off = model.idx - model.vis + 2;
    model.off = Math.max(0, Math.min(model.off, Math.max(0, n - model.vis)));
  }

  function posicionarLinhas() {
    var y = TOPO_LINHAS, i;
    for (i = 0; i < S.linhas.length; i++) {
      S.linhas[i].top = y;
      S.linhas[i].el.style.transform = 'translate3d(0,' + y + 'px,0)';
      y += S.linhas[i].t.alt;
    }
  }
  function deslocarY(r) {
    var ty = 0;
    var busca = S.modo === 'busca' && S.zona === 'rows';
    if (busca) ty = -(S.linhas[r].top - S.linhas[0].top);
    else if (S.zona === 'rows' && r >= 1) ty = -(S.linhas[r].top - 150);
    S.ty = ty;
    rowsEl.style.transform = 'translate3d(0,' + ty + 'px,0)';
    esconderAcima(r);
    heroEl.style.opacity = !busca && S.zona === 'rows' && r >= 1 ? '0' : '1';
    if (tabsEl) tabsEl.style.opacity = heroEl.style.opacity;
    if (!artEl) artEl = raiz.querySelector('.n2-art');
    artEl.style.opacity = !busca && S.zona === 'rows' && r >= 1 ? '0.25' : '1';
  }
  /* Fileiras acima da focada somem (como na Google TV), em vez de sobrar cortadas no topo. */
  function esconderAcima(r) {
    for (var i = 0; i < S.linhas.length; i++) {
      var v = (S.zona === 'rows' && i < r) ? '0' : '1';
      if (S.linhas[i]._op !== v) { S.linhas[i]._op = v; S.linhas[i].el.style.opacity = v; }
    }
  }
  function garantirPerto(r) {
    for (var i = Math.max(0, r - 1); i <= Math.min(S.linhas.length - 1, r + 2); i++) {
      if (!S.linhas[i].cheia) janela(S.linhas[i]);
    }
  }

  /* ---------- construir/atualizar a partir da home classica ---------- */
  function atualizar() {
    clearTimeout(tmAtual);
    tmAtual = setTimeout(sincronizar, 120);
  }
  /* ---------- menu de opcoes (segurar OK num cartao) ---------- */
  var lp = { pend: false, fired: false, t: 0, ign: false, last: 0, tmIgn: 0 };
  var menu = { on: false, itens: [], i: 0, item: null };
  var tmToast = 0;
  function toast(txt) {
    if (!toastEl) return;
    toastEl.textContent = txt;
    toastEl.className = 'n2-toast on';
    clearTimeout(tmToast);
    tmToast = setTimeout(function () { toastEl.className = 'n2-toast'; }, 2600);
  }
  function itensMenu(item) {
    if (!item) return [];
    var fav = B().ehFav(item);
    var t = item.type, out = [];
    var refrescar = function () { if (S.modo === 'favoritos') { heroItem = null; B().entrarFavoritos(); } else { refazerCartoes(); if (S.modo === 'radios') B().radiosRecalcular(); } };
    if (t === 'channel') {
      out.push({ t: fav ? 'Remover dos favoritos' : 'Favoritar canal', f: function () { B().alternarFav(item); toast(fav ? 'Removido dos favoritos' : 'Canal favoritado'); refrescar(); } });
      out.push({ t: 'Assistir', f: function () { B().tocarCanal(item); } });
      out.push({ t: 'Ver guia de programação', f: function () { B().guia(); } });
    } else if (t === 'movie' || t === 'series') {
      out.push({ t: fav ? 'Remover da minha lista' : 'Adicionar à minha lista', f: function () { B().alternarFav(item); toast(fav ? 'Removido da minha lista' : 'Adicionado à minha lista'); refrescar(); } });
      out.push({ t: 'Abrir detalhes', f: function () { abrirCartao(); } });
    } else if (t === 'radio') {
      var es = B().radioEstado(item);
      out.push({ t: es === 'tocando' ? 'Pausar' : (es ? 'Continuar' : 'Ouvir'), f: function () { ouvirRadio(item); } });
      out.push({ t: fav ? 'Remover dos favoritos' : 'Favoritar rádio', f: function () { B().alternarFav(item); toast(fav ? 'Removido dos favoritos' : 'Rádio favoritada'); refrescar(); pintarBotoes(); } });
      if (B().radioAgora()) {
        out.push({ t: 'Próxima rádio', f: function () { B().radioVizinha(1); setTimeout(radioMudou, 400); } });
        out.push({ t: 'Parar rádio', f: function () { B().radioParar(); radioMudou(); toast('Rádio parada'); } });
      }
    }
    return out;
  }
  function pintarMenu2() {
    var h = '<div class="n2-mt"></div>';
    for (var i = 0; i < menu.itens.length; i++) h += '<div class="n2-mi' + (i === menu.i ? ' f' : '') + '">' + esc(menu.itens[i].t) + '</div>';
    menuEl.innerHTML = h;
    menuEl.firstChild.textContent = B().nome(menu.item) || menu.item.title || menu.item.name || '';
  }
  function abrirMenu() {
    lp.fired = true;
    var m = S.linhas[S.r];
    var item = m && m.items[m.idx];
    var its = itensMenu(item);
    if (!its.length) { lp.fired = false; return; }
    menu.on = true; menu.itens = its; menu.i = 0; menu.item = item;
    pintarMenu2();
    menuEl.className = 'n2-menu on';
  }
  function fecharMenu() {
    menu.on = false;
    menuEl.className = 'n2-menu';
  }
  function menuKey(e) {
    var k = e.keyCode;
    if (k === 13) {
      if (e.repeat || lp.pend) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      var it = menu.itens[menu.i];
      fecharMenu();
      /* ate soltar o OK, repeticoes da tecla nao valem (nao reabre menu nem abre o cartao) */
      lp.ign = true;
      clearTimeout(lp.tmIgn);
      lp.tmIgn = setTimeout(function () { lp.ign = false; }, 1500);
      if (it) it.f();
    } else if (k === 38) { menu.i = Math.max(0, menu.i - 1); pintarMenu2(); }
    else if (k === 40) { menu.i = Math.min(menu.itens.length - 1, menu.i + 1); pintarMenu2(); }
    else if (k === 461 || k === 27 || k === 8) fecharMenu();
    e.preventDefault(); e.stopImmediatePropagation();
  }
  function onKeyUp(e) {
    if (e.keyCode === 13 && lp.ign) {
      lp.ign = false;
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
    if (e.keyCode !== 13 || !lp.pend) return;
    clearTimeout(lp.t);
    var disparou = lp.fired;
    lp.pend = false; lp.fired = false;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!disparou && ativo() && !menu.on) enter();
  }
  /* Radio sem logo: placeholder colorido (cor pelo nome) com a frequencia ou as iniciais. */
  function phRadio(nome, grande) {
    var n = String(nome || ''), h = 0, i;
    for (i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) % 360;
    var f = n.match(/(\d{2,3}(?:[.,]\d)?)\s*(?:fm|am)/i) || n.match(/^(\d{2,3}(?:[.,]\d)?)(?!\d)/), txt;
    if (f) txt = f[1].replace(',', '.');
    else {
      var pal = n.replace(/^(r[aá]dio|web\s*r[aá]dio|fm|a|o)\s+/i, '').split(/\s+/), w = [];
      for (i = 0; i < pal.length && w.length < 2; i++) if (/[A-Za-zÀ-ú0-9]/.test(pal[i].charAt(0))) w.push(pal[i].charAt(0).toUpperCase());
      txt = w.join('') || '♪';
    }
    var d = document.createElement('div');
    d.className = 'n2-ph rd' + (grande ? ' g' : '');
    d.style.background = 'linear-gradient(160deg,hsl(' + h + ',42%,30%),hsl(' + ((h + 40) % 360) + ',46%,14%))';
    d.innerHTML = ic('radio') + '<b></b>';
    d.lastChild.textContent = txt;
    return d;
  }
  /* Radio: ouvir/pausar, estado no destaque e na faixa "tocando agora". */
  function ouvirRadio(item) {
    var m = S.linhas[S.r];
    B().radioOuvir(item, S.zona === 'rows' && m && S.modo === 'radios' ? m.items : null);
    setTimeout(radioMudou, 250);
  }
  function radioMudou() {
    refazerCartoes();
    if (S.heroRadio && heroItem) pintarRadioMeta(heroItem);
    pintarBotoes();
    pintarAgora();
  }
  /* Barra "Tocando agora": logo, nome, estado e controles (anterior, play/pausa, proxima, timer, parar). */
  var NP_ICO = {
    prev: '<path d="M11 7l-5 5 5 5M18 7l-5 5 5 5"/>',
    next: '<path d="M6 7l5 5-5 5M13 7l5 5-5 5"/>',
    play: '<path d="M8 5.2v13.6l11.2-6.8z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M6.5 4.5h3.4v15H6.5zm7.6 0h3.4v15h-3.4z" fill="currentColor" stroke="none"/>',
    timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
    lista: '<path d="M5 7h14M5 12h14M5 17h9"/>'
  };
  function npAtivo() {
    return !!(ligado() && S.pronto && B().radioAgora());
  }
  function pintarAgora() {
    if (!nowEl) return;
    var a = ligado() && S.pronto ? B().radioAgora() : null;
    if (!a && S.zona === 'np') npSair();
    var hc0 = document.documentElement.className, tem0 = hc0.indexOf('nx2-np') !== -1;
    if (!!a !== tem0) document.documentElement.className = a ? hc0 + ' nx2-np' : hc0.replace(/\s*nx2-np/g, '');
    var sg = a ? a.name + '|' + a.pausada + '|' + a.timer + '|' + (S.zona === 'np' ? S.npI : -1) + '|' + (a.logo || '') : '';
    if (nowEl._h === sg && (sg !== '' || nowEl.className === 'n2-np')) return;
    nowEl._h = sg;
    nowEl.innerHTML = '';
    nowEl.className = 'n2-np' + (a ? ' on' : '') + (S.zona === 'np' ? ' foco' : '');
    if (!a) return;
    var lg = document.createElement('div');
    lg.className = 'np-logo';
    if (a.logo) {
      var im = document.createElement('img');
      im.alt = '';
      im.onerror = function () { lg.innerHTML = ''; lg.appendChild(phRadio(a.name)); };
      im.src = B().capa(a.logo);
      lg.appendChild(im);
    } else lg.appendChild(phRadio(a.name));
    nowEl.appendChild(lg);
    var tx = document.createElement('div');
    tx.className = 'np-tx';
    tx.innerHTML = '<b></b><span></span>';
    tx.firstChild.textContent = a.name;
    tx.lastChild.textContent = (a.pausada ? 'Pausada' : 'No ar') + (a.timer ? ' · desliga em ' + a.timer + ' min' : '');
    if (!a.pausada) tx.insertBefore(eq(), tx.lastChild);
    nowEl.appendChild(tx);
    var bt = [['prev', 'Anterior'], [a.pausada ? 'play' : 'pause', ''], ['next', 'Próxima'], ['lista', ''], ['timer', a.timer ? a.timer + ' min' : ''], ['stop', '']];
    for (var q = 0; q < bt.length; q++) {
      var bn = document.createElement('div');
      bn.className = 'np-b' + (q === 1 ? ' p' : '') + (S.zona === 'np' && q === S.npI ? ' f' : '') + (bt[q][1] ? ' t' : '');
      bn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + NP_ICO[bt[q][0]] + '</svg>' + (q === 4 && bt[q][1] ? '<i></i>' : '');
      if (q === 4 && bt[q][1]) bn.lastChild.textContent = bt[q][1];
      nowEl.appendChild(bn);
    }
  }
  function eq() {
    var e = document.createElement('em');
    e.className = 'np-eq';
    e.innerHTML = '<u></u><u></u><u></u>';
    return e;
  }
  function npEntrar() {
    var m = S.linhas[S.r];
    if (m && S.zona === 'rows') marcarFoco(m, false);
    S.npVolta = S.zona;
    S.zona = 'np'; S.npI = 1;
    nowEl._h = '';
    pintarAgora();
  }
  function npSair() {
    S.zona = S.npVolta === 'tabs' && S.modo === 'ondemand' ? 'tabs' : (S.npVolta === 'rows' && S.linhas.length ? 'rows' : 'hero');
    if (S.zona === 'rows') marcarFoco(S.linhas[S.r], true);
    else { pintarBotoes(); pintarAbas(); }
    if (nowEl) nowEl._h = '';
    pintarAgora();
  }
  function npKey(e) {
    var k = e.keyCode;
    if (k === 37) { if (S.npI > 0) S.npI--; }
    else if (k === 39) { if (S.npI < 5) S.npI++; }
    else if (k === 40 || k === 461 || k === 27 || k === 8) { npSair(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    else if (k === 13) {
      var a = B().radioAgora();
      if (a) {
        if (S.npI === 0) { B().radioVizinha(-1); setTimeout(radioMudou, 400); }
        else if (S.npI === 1) { B().radioOuvir({ name: a.name, title: a.name }); setTimeout(radioMudou, 250); }
        else if (S.npI === 2) { B().radioVizinha(1); setTimeout(radioMudou, 400); }
        else if (S.npI === 3) { npSair(); if (S.modo !== 'radios') trocarModo('radios'); else if (S.linhas.length) { S.zona = 'rows'; marcarFoco(S.linhas[S.r], true); } nowEl._h = ''; }
        else if (S.npI === 4) { var tmn = B().radioTimer(); toast(tmn ? 'A rádio desliga em ' + tmn + ' min' : 'Timer desligado'); nowEl._h = ''; }
        else { B().radioParar(); toast('Rádio parada'); radioMudou(); npSair(); }
      }
    }
    nowEl._h = '';
    pintarAgora();
    e.preventDefault(); e.stopImmediatePropagation();
  }
  function pintarRadioMeta(item) {
    var es = B().radioEstado(item), h = '';
    if (es) h += '<span class="cls ' + (es === 'tocando' ? 'aovivo' : '') + '">' + (es === 'tocando' ? 'NO AR' : 'PAUSADA') + '</span>';
    if (item.estilo) h += '<span>' + esc(item.estilo) + '</span>';
    h += '<span>Rádio</span>';
    metaEl.innerHTML = h;
  }
  function prefixo() {
    return S.modo + (S.modo === 'ondemand' ? ':' + S.odAba : '') + '#';
  }
  /* On Demand: faixa de abas (Tudo, Filmes, Series...) acima do destaque. */
  function pintarAbas() {
    if (!tabsEl) return;
    if (S.modo !== 'ondemand') { if (tabsEl.innerHTML) tabsEl.innerHTML = ''; return; }
    var ab = B().odAbas(), h = '';
    for (var i = 0; i < ab.length; i++) {
      h += '<span class="n2-tab' + (i === S.odI ? ' on' : '') + (S.zona === 'tabs' && i === S.odI ? ' f' : '') + '">' + ab[i][1] + '</span>';
    }
    if (tabsEl._h !== h) { tabsEl._h = h; tabsEl.innerHTML = h; }
  }
  /* Categoria no On Demand: na aba Tudo vai para a aba da categoria; o cartao A-Z abre a grade completa. */
  function abrirCat(it) {
    if (it.az) { B().abrirAz(it.secao); return; }
    var ab = B().odAbas();
    for (var i = 0; i < ab.length; i++) {
      if (ab[i][0] === it.secao) {
        var m = S.linhas[S.r];
        if (m && S.zona === 'rows') marcarFoco(m, false);
        S.zona = 'hero'; S.btn = 0;
        if (i === S.odI) { S.odI = -1; }
        trocarAba(i);
        irParaZona('hero');
        return;
      }
    }
    B().abrirCategoria(it.secao);
  }
  function trocarAba(i) {
    var ab = B().odAbas();
    if (i < 0 || i >= ab.length || i === S.odI) return;
    S.odI = i; S.odAba = ab[i][0];
    S.r = 0; sig = ''; heroItem = null; S.heroCat = false; S.heroRow = '';
    sincronizar();
    pintarAbas();
  }
  function dadosLinhas() {
    return (S.modo === 'aovivo' ? B().aovivo() : (S.modo === 'jogos' ? B().jogos() : (S.modo === 'busca' ? B().busca() : (S.modo === 'ondemand' ? B().ondemand(S.odAba) : (S.modo === 'favoritos' ? B().favoritos() : (S.modo === 'radios' ? B().radios() : B().linhas())))))) || [];
  }
  function modoLista() {
    return S.modo === 'aovivo' || S.modo === 'jogos' || S.modo === 'busca' || S.modo === 'ondemand' || S.modo === 'favoritos' || S.modo === 'radios';
  }
  /* Botoes do destaque: filme/serie = Assistir + Minha lista; canal = Assistir + Favoritar + Guia (+ Lembrar). */
  function botoesVisiveis() {
    if (S.heroJogo || S.heroRadio) return [0, 1, 2];
    if (S.heroCat) return [0];
    var v = S.semAssistir ? [1] : [0, 1];
    if (S.heroCanal) { v.push(2); if (S.heroProx) v.push(3); }
    return v;
  }
  function ajustarBotoes(canal) {
    S.heroCanal = canal;
    btnEls[2].lastChild.nodeValue = 'Guia';
    btnEls[1].lastChild.nodeValue = canal ? 'Favoritar' : 'Minha lista';
    btnEls[2].style.display = canal || S.heroRadio ? '' : 'none';
    btnEls[3].style.display = canal && S.heroProx ? '' : 'none';
    var v = botoesVisiveis();
    btnEls[0].style.display = S.semAssistir ? 'none' : '';
    btnEls[1].style.display = S.heroCat ? 'none' : '';
    if (v.indexOf(S.btn) === -1) S.btn = v[0];
    if (!canal) { hprogEl.style.display = 'none'; proxEl.innerHTML = ''; proxEl.style.display = 'none'; logoEl.style.display = 'none'; }
    pintarBotoes();
  }
  function trocarModo(modo) {
    if (S.modo === modo) return;
    S.modo = modo;
    S.zona = 'hero'; S.btn = 0; S.r = 0;
    if (modo === 'ondemand') { S.odAba = 'tudo'; S.odI = 0; }
    heroItem = null; heroLista = []; sig = '';
    ajustarBotoes(false);
    if (modo === 'aovivo') B().entrarAovivo();
    if (modo === 'jogos') B().entrarJogos();
    if (modo === 'ondemand') B().entrarOnDemand();
    if (modo === 'favoritos') B().entrarFavoritos();
    if (modo === 'radios') B().entrarRadios();
    clearTimeout(tmAtual);
    sincronizar();
  }
  function sincronizar() {
    if (!ligado() || !montar()) return;
    var dados = dadosLinhas();
    var modelos = [], i, d, ass = prefixo();
    for (i = 0; i < dados.length; i++) {
      d = dados[i];
      if (!d || !d.items || !d.items.length) continue;
      modelos.push({ titulo: d.title || '', items: d.items, tipo: tipoDe(d), ri: i, k: d.k });
      ass += (d.title || '') + ':' + d.items.length + ':' + tipoDe(d) + '|';
    }
    var mudouEstrutura = ass !== sig;
    /* Fileiras dinamicas (Favoritos...) aparecendo/sumindo com o foco numa fileira nao refazem a tela: evita o salto. */
    var base = '';
    for (i = 0; i < modelos.length; i++) if (DIN.indexOf(modelos[i].titulo) === -1) base += modelos[i].titulo + ':' + modelos[i].items.length + '|';
    if (mudouEstrutura && S.zona === 'rows' && S.linhas.length && S.modo !== 'favoritos' && S.modo !== 'busca' && base === sigBase) {
      favC = null;
      return;
    }
    sigBase = base;
    favC = null;
    sig = ass;
    if (mudouEstrutura) {
      var antigoR = S.r;
      var tituloAnt = S.linhas[S.r] && S.linhas[S.r].titulo, idxAnt = S.linhas[S.r] ? S.linhas[S.r].idx : 0;
      var guard = {};
      for (i = 0; i < S.linhas.length; i++) guard[S.linhas[i].titulo] = { idx: S.linhas[i].idx, off: S.linhas[i].off };
      rowsEl.innerHTML = '';
      S.linhas = [];
      for (i = 0; i < modelos.length; i++) {
        criarLinha(modelos[i], modelos[i].ri);
        var g0 = guard[modelos[i].titulo];
        if (g0) { modelos[i].idx = Math.min(g0.idx, Math.max(0, modelos[i].items.length - 1)); modelos[i].off = g0.off; }
        S.linhas.push(modelos[i]);
      }
      posicionarLinhas();
      S.r = Math.min(antigoR, Math.max(0, S.linhas.length - 1));
      if (S.zona === 'rows' && tituloAnt) {
        for (i = 0; i < S.linhas.length; i++) {
          if (S.linhas[i].titulo === tituloAnt) { S.r = i; S.linhas[i].idx = Math.min(idxAnt, S.linhas[i].items.length - 1); break; }
        }
      }
    } else {
      for (i = 0; i < S.linhas.length; i++) {
        S.linhas[i].items = modelos[i].items;
        S.linhas[i].ri = modelos[i].ri;
        S.linhas[i].k = modelos[i].k;
        for (var k = 0; k < S.linhas[i].pool.length; k++) S.linhas[i].pool[k]._i = -1;
        S.linhas[i].cheia = false;
      }
    }
    if (S.linhas.length) {
      garantirPerto(S.r);
      if (S.zona === 'rows') marcarFoco(S.linhas[S.r], true);
    }
    if (modoLista() && S.zona === 'rows' && S.linhas[S.r]) {
      var fi = S.linhas[S.r].items[S.linhas[S.r].idx];
      if (fi && fi !== heroItem) setHero(fi, true, true);
    }
    if (!window.__nx2Tela) window.__nx2Tela = B().tela();
    var primeira = !S.pronto;
    S.pronto = true;
    if (S.modo === 'busca' && S.zona !== 'rows') pintarBuscaHero();
    else if (primeira || !heroItem) iniciarDestaque();
    else if (S.modo === 'ondemand' && S.zona !== 'rows') {
      var po = primeiroOd();
      if (po && B().nome(po) !== B().nome(heroItem)) iniciarDestaque();
    }
    deslocarY(S.r);
    aplicarVisibilidade();
  }

  /* ---------- destaque ---------- */
  function primeiroOd() {
    for (var q = 0; q < S.linhas.length; q++) {
      var x = S.linhas[q].items[0];
      if (x && x.type !== 'cat') return x;
    }
    return S.linhas[0] && S.linhas[0].items[0];
  }
  function iniciarDestaque() {
    if (S.modo === 'busca') { pintarBuscaHero(); return; }
    if (modoLista()) {
      var p0 = S.modo === 'ondemand' ? primeiroOd() : (S.linhas[0] && S.linhas[0].items[0]);
      if (!p0 && S.modo === 'radios') {
        var cr = B().radiosInfo().carregado;
        S.heroCat = false; S.heroDaFoco = false; S.heroJogo = false; S.heroRadio = false;
        tagEl.textContent = 'Rádios';
        titleEl.textContent = cr ? 'Nenhuma rádio disponível' : 'Carregando…';
        metaEl.innerHTML = '';
        descEl.textContent = cr ? 'Não foi possível carregar as rádios agora. Verifique a conexão e tente de novo.' : '';
        hprogEl.style.display = 'none'; proxEl.innerHTML = ''; proxEl.style.display = 'none'; logoEl.style.display = 'none';
        trocarFundo('');
        ajustarTitulo();
        return;
      }
      if (!p0 && S.modo === 'favoritos') {
        var cf = B().favInfo().carregado;
        S.heroCat = false; S.heroDaFoco = false; S.heroJogo = false; S.heroRadio = false;
        tagEl.textContent = 'Favoritos';
        titleEl.textContent = cf ? 'Nenhum favorito ainda' : 'Carregando…';
        metaEl.innerHTML = '';
        descEl.textContent = cf ? 'Favorite canais, filmes, séries, animes e rádios com o botão Minha lista / Favoritar no destaque, ou com a tecla amarela do controle. Eles aparecem aqui, separados por tipo.' : '';
        hprogEl.style.display = 'none'; proxEl.innerHTML = ''; proxEl.style.display = 'none'; logoEl.style.display = 'none';
        btnEls[0].style.display = 'none'; btnEls[1].style.display = 'none'; btnEls[2].style.display = 'none'; btnEls[3].style.display = 'none';
        trocarFundo('');
        ajustarSinopse(); ajustarTitulo();
      }
      if (!p0 && S.modo === 'ondemand') { tagEl.textContent = 'On Demand'; titleEl.textContent = 'Carregando…'; metaEl.innerHTML = ''; descEl.textContent = ''; }
      heroLista = p0 ? [p0] : [];
      heroIdx = 0;
      pintarPontos();
      setHero(p0 || null, true, true);
      return;
    }
    var lista = B().destaques() || [];
    var atual = B().heroItem();
    if (atual && lista.length === 0) lista = [atual];
    heroLista = lista;
    heroIdx = 0;
    if (atual) {
      for (var i = 0; i < lista.length; i++) if (B().nome(lista[i]) === B().nome(atual)) heroIdx = i;
    }
    pintarPontos();
    setHero(atual || lista[0] || null, false, true);
    reagendarRotacao();
  }
  function pintarPontos() {
    var h = '';
    if (heroLista.length > 1 && !B().heroContinua()) {
      for (var i = 0; i < heroLista.length; i++) h += '<i' + (i === heroIdx ? ' class="on"' : '') + '></i>';
    }
    dotsEl.innerHTML = h;
  }
  function trocarFundo(url) {
    if (!url) {
      heroUrl = '';
      bgA.className = 'n2-bg';
      bgB.className = 'n2-bg';
      return;
    }
    if (url === heroUrl) return;
    heroUrl = url;
    var im = new Image();
    im.onload = function () {
      if (url !== heroUrl) return;
      var entra = camadaA ? bgB : bgA, sai = camadaA ? bgA : bgB;
      entra.style.backgroundImage = 'url("' + url + '")';
      entra.className = 'n2-bg on';
      sai.className = 'n2-bg';
      camadaA = !camadaA;
    };
    im.src = url;
  }
  /* Sinopse inteira: reduz a fonte (ate o minimo) ate caber; se ainda assim nao couber, corta com reticencias. */
  function ajustarSinopse() {
    descEl.style.webkitLineClamp = '';
    descEl.style.display = (heroItem && heroItem.type === 'channel' && !descEl.textContent) ? 'none' : 'block';
    var tx = parseFloat(raiz.style.getPropertyValue('--tx')) || 1;
    var tam = 28 * tx, min = 21 * tx;
    descEl.style.fontSize = tam + 'px';
    var guarda = 0;
    while (descEl.scrollHeight > descEl.clientHeight + 1 && tam > min && guarda++ < 8) {
      tam -= 1.5 * tx;
      descEl.style.fontSize = tam + 'px';
    }
    if (descEl.scrollHeight > descEl.clientHeight + 1) {
      var lh = tam * 1.38;
      var linhas = Math.max(2, Math.floor(descEl.clientHeight / lh));
      descEl.style.display = '-webkit-box';
      descEl.style.webkitBoxOrient = 'vertical';
      descEl.style.webkitLineClamp = String(linhas);
    }
  }
  function pintarMeta(item, f) {
    var h = '';
    var nota = f && f.nota ? (Math.round(f.nota * 10) / 10).toFixed(1) : '';
    var ano = (f && f.ano) || item.year || '';
    if (nota) h += '<span class="nota">★ ' + nota + '</span>';
    if (ano) h += '<span>' + ano + '</span>';
    if (f && f.duracao) h += '<span>' + Math.floor(f.duracao / 60) + 'h ' + ('0' + (f.duracao % 60)).slice(-2) + 'min</span>';
    if (f && f.generos && f.generos.length) h += '<span>' + f.generos.slice(0, 3).join(' · ') + '</span>';
    var ct = item && B().continuar(item);
    if (ct) {
      var pc = ct.dur ? Math.max(2, Math.min(100, Math.round(ct.pos / ct.dur * 100))) : 0;
      h += '<div class="cont"><span class="cont-bar"><i style="width:' + pc + '%"></i></span><span class="cont-t">' +
        (ct.temp ? 'T' + ct.temp + ' · E' + ct.ep + ' · ' : '') + 'Parou em <b>' + tempo(ct.pos) + '</b> de ' + tempo(ct.dur) +
        '</span><span class="cont-r">Restam ' + minutos(ct.resta) + '</span></div>';
    }
    metaEl.innerHTML = h;
  }
  /* Titulo do destaque: reduz a fonte ate caber em 2 linhas; se ainda nao couber, corta com reticencias. */
  function ajustarTitulo() {
    var tx = parseFloat(raiz.style.getPropertyValue('--tx')) || 1;
    var tam = 72 * tx, min = 44 * tx, guarda = 0;
    titleEl.style.webkitLineClamp = '';
    titleEl.style.display = 'block';
    titleEl.style.maxHeight = 'none';
    titleEl.style.fontSize = tam + 'px';
    var maxH = function () { return tam * 1.06 * 2 + 2; };
    while (titleEl.scrollHeight > maxH() && tam > min && guarda++ < 12) {
      tam -= 3 * tx;
      titleEl.style.fontSize = tam + 'px';
    }
    if (titleEl.scrollHeight > maxH()) {
      titleEl.style.display = '-webkit-box';
      titleEl.style.webkitBoxOrient = 'vertical';
      titleEl.style.webkitLineClamp = '2';
    }
  }
  function minutos(seg) {
    var m = Math.max(1, Math.round(seg / 60));
    return m >= 60 ? Math.floor(m / 60) + 'h ' + ('0' + (m % 60)).slice(-2) + 'min' : m + ' min';
  }
  function tempo(seg) {
    var h = Math.floor(seg / 3600), m = Math.floor(seg % 3600 / 60), x = seg % 60;
    return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + x).slice(-2);
  }
  function hhmm(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  /* Canal no destaque: programa no ar (EPG) em vez de ficha de filme. */
  function pintarLembrete(item) {
    if (!S.heroProx) return;
    btnEls[3].lastChild.nodeValue = B().temLembrete(item, S.heroProx.start) ? 'Lembrete ativo' : 'Lembrar às ' + hhmm(S.heroProx.start);
  }
  /* Favoritos: estrela no cartao (cache dos nomes; limpa ao favoritar) */
  var favC = null;
  function ehFavC(item) {
    if (!item) return false;
    if (!favC) { favC = {}; var a = B().favNomes() || []; for (var q = 0; q < a.length; q++) favC[a[q]] = true; }
    return !!favC[String(item.title || item.name || '').replace(/^\s+|\s+$/g, '')];
  }
  function estrelaNoCartao(card, item) {
    if (!ehFavC(item)) return;
    var st = document.createElement('span');
    st.className = 'n2-star';
    st.textContent = '★';
    card.appendChild(st);
  }
  /* Repinta os cartoes visiveis (sem refazer as fileiras) para a estrela aparecer/sumir na hora. */
  function refazerCartoes() {
    favC = null;
    for (var i = 0; i < S.linhas.length; i++) {
      var m = S.linhas[i];
      for (var k = 0; k < m.pool.length; k++) m.pool[k]._i = -1;
      m.cheia = false;
    }
    if (S.linhas.length) {
      garantirPerto(S.r);
      if (S.zona === 'rows') marcarFoco(S.linhas[S.r], true);
    }
  }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  /* Jogo no destaque: escudos grandes e placar, estado, canal e os proximos jogos da fileira. */
  function pintarJogoHero(item) {
    var inf = B().jogoInfo(item);
    tagEl.textContent = inf.vivo ? 'Jogo ao vivo' : (inf.fim ? 'Encerrado' : (inf.futuro ? 'Em breve' : 'Jogo'));
    titleEl.textContent = (item.casa || '') + ' × ' + (item.fora || '');
    var meta = inf.vivo ? '<span class="cls aovivo">AO VIVO</span>' : '';
    if (inf.tempo) meta += '<span>' + esc(inf.tempo) + '</span>';
    else if (!inf.vivo) meta += '<span>' + esc(inf.quando) + '</span>';
    if (inf.hora && inf.futuro) meta += '<span>' + inf.hora + '</span>';
    if (inf.liga) meta += '<span>' + esc(inf.liga) + '</span>';
    meta += inf.canal ? '<span class="cls">' + esc(inf.canal) + '</span>' : '<span>Sem canal na lista</span>';
    metaEl.innerHTML = meta;
    descEl.textContent = '';
    hprogEl.style.display = 'none';
    btnEls[0].lastChild.nodeValue = inf.temCanal ? 'Assistir' : 'Ver jogo';
    btnEls[1].lastChild.nodeValue = 'Ficha do jogo';
    btnEls[2].lastChild.nodeValue = 'Tabelas';
    btnEls[2].style.display = '';
    btnEls[3].style.display = 'none';
    pintarBotoes();
    logoEl.className = 'n2-chlogo jg';
    logoEl.innerHTML = '';
    var cr = function (nome, logo) {
      var d = document.createElement('div');
      d.className = 'n2-jhx';
      var c = document.createElement('div');
      c.className = 'n2-js';
      c.appendChild(B().escudo(nome, logo));
      d.appendChild(c);
      var n = document.createElement('div');
      n.className = 'n2-jn';
      n.textContent = nome || '';
      d.appendChild(n);
      return d;
    };
    logoEl.appendChild(cr(item.casa, item.casaLogo));
    var pl = document.createElement('div');
    pl.className = 'n2-jhp';
    pl.textContent = !inf.futuro && inf.pc !== null && inf.pf !== null ? inf.pc + ' × ' + inf.pf : (inf.futuro ? inf.hora : '×');
    logoEl.appendChild(pl);
    logoEl.appendChild(cr(item.fora, item.foraLogo));
    logoEl.style.display = '';
    var h = '', n = 0, q, m = S.linhas[S.r], lista = m ? m.items : [];
    var pos = lista.indexOf(item);
    for (q = pos + 1; q < lista.length && n < 3; q++, n++) {
      var jx = lista[q], ix = B().jogoInfo(jx);
      h += '<span><i>' + (ix.vivo ? 'AO VIVO' : ix.hora) + '</i> ' + esc(jx.casa) + ' × ' + esc(jx.fora) + '</span>';
    }
    if (h) { proxEl.innerHTML = '<b>Em seguida</b>' + h; proxEl.style.display = ''; proxEl.style.gridTemplateColumns = 'repeat(3,minmax(0,1fr))'; }
    else { proxEl.innerHTML = ''; proxEl.style.display = 'none'; }
    ajustarTitulo();
  }
  /* Busca sem item em foco: so o convite e a contagem de resultados. */
  function pintarBuscaHero() {
    var inf = B().buscaInfo();
    clearTimeout(tmHero);
    heroItem = null;
    S.heroDaFoco = false; S.heroJogo = false; S.heroCat = false; S.heroRadio = false;
    tagEl.textContent = 'Buscar';
    titleEl.textContent = inf.q ? inf.q.toUpperCase() : 'O que vamos assistir?';
    metaEl.innerHTML = inf.q.length >= 2 && inf.texto ? '<span>' + esc(inf.texto) + '</span>' : '';
    descEl.textContent = inf.q.length < 2 ? 'Digite o nome de um canal, filme, série, anime ou dorama. Dá para usar o teclado da tela, o do celular ou ocultar o teclado com o botão amarelo.' : '';
    proxEl.innerHTML = ''; proxEl.style.display = 'none';
    hprogEl.style.display = 'none';
    logoEl.style.display = 'none';
    trocarFundo('');
    ajustarTitulo();
    ajustarSinopse();
  }
  /* Busca: o foco passa entre o teclado (app.js) e as fileiras de resultados (aqui). */
  function syncBusca() {
    if (S.modo !== 'busca') return;
    var z = B().buscaZona();
    if (z === 'results' && S.zona !== 'rows') {
      if (!S.linhas.length) { B().buscaVoltar(); return; }
      S.r = 0;
      irParaZona('rows');
      focarCartao();
    } else if (z !== 'results' && S.zona === 'rows') {
      var m = S.linhas[S.r];
      if (m) marcarFoco(m, false);
      S.r = 0;
      irParaZona('hero');
      deslocarY(0);
      pintarBuscaHero();
    }
    aplicarVisibilidade();
  }
  function pintarCanalHero(item) {
    logoEl.className = 'n2-chlogo';
    var canal = B().nome(item) || '';
    var ci = B().canalInfo(item) || {};
    metaEl.innerHTML = '<span>' + esc(canal) + '</span>';
    descEl.textContent = '';
    proxEl.innerHTML = ''; proxEl.style.display = 'none'; proxEl.style.gridTemplateColumns = '';
    hprogEl.style.display = 'none';
    logoEl.innerHTML = '';
    if (item.logo) {
      var im = document.createElement('img');
      im.alt = '';
      im.src = B().capa(item.logo);
      logoEl.appendChild(im);
      logoEl.style.display = '';
    } else logoEl.style.display = 'none';
    ajustarSinopse();
    var chave = item.name || item.title || '';
    var aplicar = function (info) {
      if (heroItem !== item) return;
      var meta = '<span>' + esc(canal) + '</span>';
      var texto = '';
      if (info && info.titulo) {
        titleEl.textContent = info.titulo;
        meta += '<span class="cls aovivo">AO VIVO</span>';
        texto = info.desc || '';
        var cl = /\b(livre|10|12|14|16|18)\s*anos\b/i.exec(texto);
        if (cl) meta += '<span class="cls">' + (/livre/i.test(cl[1]) ? 'L' : cl[1]) + '</span>';
      } else {
        titleEl.textContent = canal;
        meta += '<span class="cls aovivo">AO VIVO</span>';
        texto = 'Programação não disponível no momento.';
      }
      if (ci.cat) meta += '<span>' + esc(ci.cat) + '</span>';
      if (ci.qual) meta += '<span class="cls">' + ci.qual + '</span>';
      if (ci.origem) meta += '<span class="cls">' + esc(ci.origem) + '</span>';
      metaEl.innerHTML = meta;
      descEl.textContent = texto;
      if (info && info.start && info.stop > info.start) {
        var pr = Math.min(1, Math.max(0, (Date.now() - info.start) / (info.stop - info.start)));
        hprogEl.innerHTML = '<span>' + hhmm(info.start) + '</span><div class="n2-hbar"><i style="width:' + Math.round(pr * 100) + '%"></i></div><span>' + hhmm(info.stop) + '</span><em>faltam ' + minutos(Math.max(60, (info.stop - Date.now()) / 1000)) + '</em>';
        hprogEl.style.display = '';
      } else hprogEl.style.display = 'none';
      var seg = info && info.seguintes || [];
      if (seg.length) {
        var h = '<b>A seguir</b>';
        for (var q = 0; q < seg.length; q++) h += '<span><i>' + hhmm(seg[q].start) + '</i> ' + esc(seg[q].titulo) + '</span>';
        proxEl.innerHTML = h;
        proxEl.style.display = '';
      }
      S.heroProx = info && info.prox && info.prox.start ? info.prox : null;
      ajustarBotoes(true);
      pintarLembrete(item);
      ajustarTitulo();
      ajustarSinopse();
    };
    var c = epgCache[chave];
    if (c && Date.now() - c.t < 60000) { aplicar(c.info); return; }
    B().programa(item).then(function (info) {
      epgCache[chave] = { t: Date.now(), info: info };
      aplicar(info);
    }).catch(function () { aplicar(null); });
  }
  function setHero(item, daFoco, imediato) {
    clearTimeout(tmHero);
    var rodar = function () {
      if (!item) return;
      heroItem = item;
      S.heroJogo = false;
      S.heroCat = false;
      S.heroRadio = false;
      S.heroDaFoco = !!daFoco;
      S.semAssistir = !!daFoco && S.heroRow === 'Continue assistindo';
      S.heroRadio = false;
      if (item.type === 'radio') {
        S.heroRadio = true; S.heroProx = null; S.semAssistir = false;
        tagEl.textContent = S.modo === 'radios' ? (S.heroRow || 'Rádios') : 'Rádio favorita';
        titleEl.textContent = item.title || item.name || '';
        pintarRadioMeta(item);
        descEl.textContent = 'Toca em segundo plano enquanto você navega pelo app. Use o Timer para desligar sozinha.';
        hprogEl.style.display = 'none';
        proxEl.innerHTML = ''; proxEl.style.display = 'none';
        ajustarBotoes(false);
        logoEl.className = 'n2-chlogo rad';
        logoEl.innerHTML = '';
        if (item.logo) {
          var li = document.createElement('img');
          li.alt = '';
          li.onerror = function () { if (li.parentNode) { logoEl.innerHTML = ''; logoEl.appendChild(phRadio(item.title, true)); } };
          li.src = B().capa(item.logo);
          logoEl.appendChild(li);
        } else logoEl.appendChild(phRadio(item.title, true));
        logoEl.style.display = '';
        ajustarSinopse();
        ajustarTitulo();
        trocarFundo('');
        heroEl.className = 'n2-hero sai';
        void heroEl.offsetWidth;
        heroEl.className = 'n2-hero';
        return;
      }
      if (item.type === 'cat') {
        S.heroCat = true; S.heroProx = null; S.semAssistir = false;
        tagEl.textContent = 'On Demand';
        titleEl.textContent = item.title;
        metaEl.innerHTML = item.count ? '<span>' + item.count.toLocaleString('pt-BR') + ' títulos</span>' : '';
        descEl.textContent = item.az ? 'Todos os títulos em ordem alfabética, com filtro por letra.' : 'Lançamentos, em alta, gêneros, sua lista e o que você está assistindo em ' + item.title + '.';
        hprogEl.style.display = 'none';
        btnEls[0].lastChild.nodeValue = item.az ? 'Abrir A–Z' : 'Explorar';
        ajustarBotoes(false);
        ajustarSinopse();
        ajustarTitulo();
        trocarFundo(item.capas && item.capas[0] ? B().capa(item.capas[0]) : '');
        heroEl.className = 'n2-hero sai';
        void heroEl.offsetWidth;
        heroEl.className = 'n2-hero';
        return;
      }
      var f = B().ficha(item);
      if (item.casa && item.fora) {
        S.heroProx = null;
        S.heroJogo = true;
        S.semAssistir = false;
        ajustarBotoes(false);
        pintarJogoHero(item);
        trocarFundo('');
        heroEl.className = 'n2-hero sai';
        void heroEl.offsetWidth;
        heroEl.className = 'n2-hero';
        return;
      }
      var ao = item.type === 'channel';
      tagEl.textContent = ao ? 'Ao vivo agora' : (B().heroContinua() && !daFoco ? 'Continue assistindo' : (daFoco ? (S.modo === 'busca' ? 'Resultado da busca' : (S.modo === 'ondemand' ? (S.heroRow || 'On Demand') : (S.modo === 'favoritos' ? (S.heroRow || 'Favoritos') : 'NX Connect recomenda'))) : (S.modo === 'ondemand' ? 'On Demand' : 'Em alta')));
      titleEl.textContent = B().nome(item) || '';
      if (ao) {
        btnEls[0].lastChild.nodeValue = 'Assistir';
        S.heroProx = null;
        ajustarBotoes(true);
        pintarCanalHero(item);
        ajustarTitulo();
        trocarFundo('');
        heroEl.className = 'n2-hero sai';
        void heroEl.offsetWidth;
        heroEl.className = 'n2-hero';
        return;
      }
      hprogEl.style.display = 'none';
      pintarMeta(item, f);
      var ct = B().continuar(item);
      if (ct) tagEl.textContent = 'Continue assistindo';
      btnEls[0].lastChild.nodeValue = ct ? 'Continuar' : 'Assistir';
      S.heroProx = null;
      ajustarBotoes(false);
      descEl.textContent = (f && f.sinopse) || item.sinopsePt || item.overview || '';
      ajustarSinopse();
      ajustarTitulo();
      trocarFundo(B().fundo(item));
      heroEl.className = 'n2-hero sai';
      void heroEl.offsetWidth;
      heroEl.className = 'n2-hero';
      if (!f && item.title && B().fichaAsync) {
        B().fichaAsync(item).then(function (ff) {
          if (ff && heroItem === item) {
            pintarMeta(item, ff);
            descEl.textContent = ff.sinopse || descEl.textContent;
            ajustarSinopse();
            trocarFundo(B().fundo(item));
          }
        }).catch(function () {});
      }
    };
    if (imediato || leve()) rodar();
    else tmHero = setTimeout(rodar, 170);
  }
  function reagendarRotacao() {
    clearInterval(tmRot);
    tmRot = 0;
    if (modoLista() || leve() || heroLista.length < 2 || B().heroContinua()) return;
    tmRot = setInterval(function () {
      if (!ativo() || S.zona !== 'hero' || S.heroDaFoco || document.hidden) return;
      heroIdx = (heroIdx + 1) % heroLista.length;
      pintarPontos();
      setHero(heroLista[heroIdx], false, true);
    }, 8000);
  }

  /* ---------- foco ---------- */
  function pintarBotoes() {
    if (S.heroRadio && heroItem) {
      var re = B().radioEstado(heroItem), rf = ehFavC(heroItem), tm = B().radioTimerMin();
      btnEls[0].lastChild.nodeValue = re === 'tocando' ? 'Pausar' : (re ? 'Continuar' : 'Ouvir');
      btnEls[1].lastChild.nodeValue = rf ? 'Remover' : 'Favoritar';
      btnEls[2].lastChild.nodeValue = tm ? 'Timer · ' + tm + ' min' : 'Timer';
      var u0 = btnEls[0].querySelector('use'), u1 = btnEls[1].querySelector('use'), u2 = btnEls[2].querySelector('use');
      if (u0) u0.setAttribute('href', re === 'tocando' ? '#n2-pause' : '#n2-play');
      if (u1) u1.setAttribute('href', rf ? '#n2-minus' : '#n2-plus');
      if (u2) u2.setAttribute('href', '#n2-timer');
    } else {
      var v0 = btnEls[0].querySelector('use'), v2 = btnEls[2].querySelector('use');
      if (v0 && v0.getAttribute('href') !== '#n2-play') v0.setAttribute('href', '#n2-play');
      if (v2 && v2.getAttribute('href') !== '#n2-tv') v2.setAttribute('href', '#n2-tv');
    }
    if (!S.heroJogo && !S.heroCat && !S.heroRadio && heroItem) {
      var ja = S.modo === 'favoritos' || ehFavC(heroItem);
      btnEls[1].lastChild.nodeValue = S.heroCanal ? (ja ? 'Remover' : 'Favoritar') : (S.modo === 'favoritos' ? 'Remover' : (ja ? 'Remover da lista' : 'Minha lista'));
      var us = btnEls[1].querySelector('use');
      if (us) us.setAttribute('href', ja ? '#n2-minus' : '#n2-plus');
    }
    btnEls[0].className = 'n2-btn p' + (S.zona === 'hero' && S.btn === 0 ? ' f' : '');
    btnEls[1].className = 'n2-btn' + (S.zona === 'hero' && S.btn === 1 ? ' f' : '');
    btnEls[2].className = 'n2-btn' + (S.zona === 'hero' && S.btn === 2 ? ' f' : '');
    btnEls[3].className = 'n2-btn' + (S.zona === 'hero' && S.btn === 3 ? ' f' : '');
  }
  function pintarMenu() {
    var itens = railEl.children;
    for (var i = 0; i < itens.length; i++) {
      var c = 'n2-ri' + (MENU[i][2] === S.modo ? ' on' : '') + (S.rail && i === S.mi ? ' f' : '');
      if (itens[i].className !== c) itens[i].className = c;
    }
    railEl.className = 'n2-rail' + (S.rail ? ' open' : '');
  }
  function irParaZona(zona) {
    var anterior = S.linhas[S.r];
    if (anterior && S.zona === 'rows') marcarFoco(anterior, false);
    S.zona = zona;
    pintarBotoes();
    pintarAbas();
    if (zona === 'hero') {
      deslocarY(S.r);
      if (!S.heroDaFoco) setHero(heroLista[heroIdx] || heroItem, false, false);
    }
  }
  function focarCartao() {
    var m = S.linhas[S.r];
    if (!m) return;
    garantirPerto(S.r);
    rolar(m);
    janela(m);
    marcarFoco(m, true);
    deslocarY(S.r);
    var item = m.items[m.idx];
    S.heroRow = m.titulo;
    if (!S.dica && item && itensMenu(item).length) {
      S.dica = true;
      var vis = 0;
      try { vis = parseInt(localStorage.getItem('nx_dica_ok') || '0', 10) || 0; } catch (eD) {}
      if (vis < 3) { try { localStorage.setItem('nx_dica_ok', String(vis + 1)); } catch (eD2) {} toast('Segure OK para ver mais opções (favoritar…)'); }
    }
    if (!modoLista()) B().focar(m.ri, m.idx);
    if (item) setHero(item, true, false);
  }
  function abrirCartao() {
    var m = S.linhas[S.r];
    if (m && S.modo === 'aovivo') B().tocarCanal(m.items[m.idx]);
    else if (m && S.modo === 'jogos') B().abrirJogo(m.items[m.idx]);
    else if (m && S.modo === 'busca') B().buscaAbrir(m.k, m.idx, m.items[m.idx]);
    else if (m && S.modo === 'favoritos') { var fi0 = m.items[m.idx]; if (fi0 && fi0.type === 'radio') ouvirRadio(fi0); else B().abrirFav(fi0); }
    else if (m && S.modo === 'radios') ouvirRadio(m.items[m.idx]);
    else if (m && S.modo === 'ondemand') { var oi = m.items[m.idx]; if (oi && oi.type === 'cat') abrirCat(oi); else B().abrirOd(oi); }
    else if (m) B().abrir(m.ri, m.idx);
  }
  function enter() {
    if (S.rail) {
      var sec = MENU[S.mi][2];
      S.rail = false;
      pintarMenu();
      if (sec === 'home') { trocarModo('home'); atualizar(); return; }
      if (sec === 'aovivo') { trocarModo('aovivo'); return; }
      if (sec === 'jogos') { trocarModo('jogos'); return; }
      if (sec === 'ondemand') { trocarModo('ondemand'); return; }
      if (sec === 'favoritos') { trocarModo('favoritos'); return; }
      if (sec === 'radios') { trocarModo('radios'); return; }
      B().secao(sec);
      return;
    }
    if (S.zona === 'hero') {
      var it = S.heroDaFoco ? heroItem : (heroLista[heroIdx] || heroItem);
      if (!it) return;
      if (S.heroRadio) {
        if (S.btn === 0) ouvirRadio(it);
        else if (S.btn === 1) { B().alternarFav(it); if (S.modo === 'favoritos') { S.heroRadio = false; heroItem = null; B().entrarFavoritos(); } else { if (S.modo === 'radios') B().radiosRecalcular(); refazerCartoes(); pintarBotoes(); } }
        else { var tmn = B().radioTimer(); toast(tmn ? 'A rádio desliga em ' + tmn + ' min' : 'Timer desligado'); pintarBotoes(); pintarAgora(); }
        return;
      }
      if (S.heroCat) { abrirCat(it); return; }
      if (S.modo === 'ondemand') { B().abrirOd(it); return; }
      if (S.heroJogo) {
        if (S.btn === 0) B().abrirJogo(it);
        else if (S.btn === 1) B().fichaJogo(it);
        else B().tabelasJogos();
        return;
      }
      if (S.heroCanal) {
        if (S.btn === 0) B().tocarCanal(it);
        else if (S.btn === 1) { B().lista(it); if (S.modo === 'favoritos') { heroItem = null; B().entrarFavoritos(); } else { refazerCartoes(); pintarBotoes(); } }
        else if (S.btn === 2) B().guia();
        else if (S.heroProx) { B().lembrar(it, S.heroProx); pintarLembrete(it); }
      } else if (S.btn === 0) B().abrirHero(it); else { B().lista(it); if (S.modo !== 'favoritos') { refazerCartoes(); pintarBotoes(); } }
      if (S.modo === 'favoritos' && S.btn === 1) { S.heroCat = false; heroItem = null; B().entrarFavoritos(); }
      return;
    }
    abrirCartao();
  }

  function onKey(e) {
    if (!ativo()) return;
    var k = e.keyCode;
    var tratou = true;
    if (menu.on) { menuKey(e); return; }
    if (S.zona === 'np') { npKey(e); return; }
    if (S.modo === 'busca') {
      if (k === 461 || k === 27 || k === 8) return;
      if (B().buscaZona() !== 'results') { setTimeout(syncBusca, 40); return; }
      if (S.zona !== 'rows') syncBusca();
    }
    if (k === 13 && S.zona === 'rows' && !S.rail) {
      var mm = S.linhas[S.r];
      if (mm && itensMenu(mm.items[mm.idx]).length) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (lp.ign) return;
        var agora = Date.now();
        if ((e.repeat || (lp.pend && agora - lp.last < 1200)) && lp.pend) { lp.last = agora; return; }
        lp.last = agora;
        clearTimeout(lp.t);
        lp.pend = true; lp.fired = false;
        lp.t = setTimeout(abrirMenu, 550);
        return;
      }
    }
    if (k === 461 || k === 27 || k === 8) {
      if (S.rail) { S.rail = false; pintarMenu(); if (S.zona === 'rows') marcarFoco(S.linhas[S.r], true); }
      else if (modoLista()) { trocarModo('home'); atualizar(); }
      else tratou = false;
    } else if (S.rail) {
      if (k === 38) S.mi = Math.max(0, S.mi - 1);
      else if (k === 40) S.mi = Math.min(MENU.length - 1, S.mi + 1);
      else if (k === 39) { S.rail = false; if (S.zona === 'rows') marcarFoco(S.linhas[S.r], true); }
      else if (k === 13) enter();
      else tratou = false;
      if (tratou) pintarMenu();
    } else if (S.zona === 'tabs') {
      if (k === 37) { if (S.odI > 0) trocarAba(S.odI - 1); else { S.rail = true; pintarMenu(); } }
      else if (k === 39) trocarAba(S.odI + 1);
      else if (k === 40) irParaZona('hero');
      else if (k === 13) irParaZona('hero');
      else if (k === 38 && npAtivo()) npEntrar();
      else if (k !== 38) tratou = false;
      pintarAbas();
    } else if (S.zona === 'hero') {
      if (S.modo === 'ondemand' && k === 38) { irParaZona('tabs'); }
      else if (k === 38 && !S.heroDaFoco && S.modo !== 'busca' && npAtivo()) npEntrar();
      else if (k === 37) { if (S.btn > 0) { S.btn = 0; pintarBotoes(); } else { S.rail = true; pintarMenu(); } }
      else if (k === 39) { var vb = botoesVisiveis(); var ix = vb.indexOf(S.btn); if (ix < vb.length - 1) { S.btn = vb[ix + 1]; pintarBotoes(); } }
      else if (k === 38 && S.heroDaFoco) {
        S.heroRow = ''; S.btn = 0;
        setHero(heroLista[heroIdx] || heroItem, false, true);
        reagendarRotacao();
      }
      else if (k === 40) { if (S.linhas.length) { irParaZona('rows'); S.r = 0; focarCartao(); } }
      else if (k === 13) enter();
      else tratou = false;
    } else {
      var m = S.linhas[S.r];
      if (!m) { tratou = false; }
      else if (k === 39) { if (m.idx < m.items.length - 1) { m.idx++; focarCartao(); } }
      else if (k === 37) {
        if (m.idx > 0) { m.idx--; focarCartao(); }
        else if (S.modo !== 'busca') { marcarFoco(m, false); S.rail = true; pintarMenu(); }
      }
      else if (k === 40) { if (S.r < S.linhas.length - 1) { marcarFoco(m, false); S.r++; focarCartao(); } }
      else if (k === 38) {
        marcarFoco(m, false);
        if (S.r > 0) { S.r--; focarCartao(); }
        else if (S.modo === 'busca') { B().buscaVoltar(); syncBusca(); }
        else { irParaZona('hero'); }
      }
      else if (k === 13) enter();
      else tratou = false;
    }
    if (tratou) { e.preventDefault(); e.stopImmediatePropagation(); }
  }

  /* ---------- visibilidade ---------- */
  function aplicarVisibilidade() {
    var tela = document.getElementById('screen-home');
    if (!tela || !raiz) return;
    var t = window.__nx2Tela;
    var on = ligado() && S.pronto && (t === 'home' || t === 'info' || t === 'series' || t === 'jogoshoje' || t === 'tabela' || t === 'fichajogo' || (t === 'search' && S.modo === 'busca'));
    var h = document.documentElement;
    if (ligado() && h.className.indexOf('nx2-tema') === -1) h.className += ' nx2-tema';
    else if (!ligado()) h.className = h.className.replace(/\s*nx2-tema/g, '');
    var hc = document.documentElement.className;
    var bz = on && S.modo === 'busca';
    var bzr = bz && S.zona === 'rows';
    var h1 = hc.replace(/\s*nx2-busca(-res)?/g, '') + (bz ? ' nx2-busca' : '') + (bzr ? ' nx2-busca-res' : '');
    h1 = h1.replace(/\s*nx2-vis/g, '') + (on ? ' nx2-vis' : '');
    h1 = h1.replace(/\s*nx2-ficha/g, '') + (ligado() && (t === 'info' || t === 'series') ? ' nx2-ficha' : '');
    h1 = h1.replace(/\s*nx2-od(?![-\w])/g, '') + (on && S.modo === 'ondemand' ? ' nx2-od' : '');
    if (h1 !== hc) document.documentElement.className = h1;
    pintarAbas();
    pintarAgora();
    var tem = tela.className.indexOf('nx2-on') !== -1;
    if (on || !ligado()) document.documentElement.className = document.documentElement.className.replace(/\s*nx2-boot/g, '');
    if (on && !tem) tela.className += ' nx2-on';
    else if (!on && tem) tela.className = tela.className.replace(/\s*nx2-on/g, '');
    if (on) { pintarBotoes(); pintarMenu(); }
  }
  function aoMostrar(nome) {
    window.__nx2Tela = nome;
    if (!ligado()) { aplicarVisibilidade(); return; }
    if (window.SaimoPerf) SaimoPerf.aplicar();
    if (nome === 'search') {
      var th = document.getElementById('screen-home');
      if (th && th.className.indexOf('hidden') === -1 && S.modo !== 'busca') {
        if (!raiz) montar();
        S.modoAntes = S.modo;
        trocarModo('busca');
      }
    } else if (nome === 'home') {
      if (S.modo === 'busca') trocarModo(S.modoAntes || 'home');
      if (!raiz) montar();
      atualizar();
      reagendarRotacao();
    }
    aplicarVisibilidade();
  }

  /* A home classica continua atualizando por baixo (Xtream, listas, ao vivo): confere a cada 1,5 s. */
  function assinatura() {
    var d = dadosLinhas(), h = prefixo();
    for (var i = 0; i < d.length; i++) if (d[i] && d[i].items && d[i].items.length) h += (d[i].title || '') + ':' + d[i].items.length + ':' + tipoDe(d[i]) + '|';
    return h;
  }
  setInterval(function () {
    if (!ligado() || !B() || !B().ativo()) return;
    pintarAgora();
    if (!S.pronto || assinatura() !== sig) atualizar();
  }, 1500);

  window.NX2 = { atualizar: atualizar, aoMostrar: aoMostrar, ativo: function () { return ativo(); }, ligado: ligado };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
})();
