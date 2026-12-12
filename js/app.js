/* Application : navigation, écrans, progression, révision, chrono */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const view = $('#view'), overlay = $('#overlay');

  /* ---------- Stockage ---------- */
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('cfop.' + k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('cfop.' + k, JSON.stringify(v)); } catch (e) { } }
  };
  const status = store.get('status', {});   // id -> 0/1/2
  const algPick = store.get('algPick', {}); // id -> algo choisi (texte)
  const myAlgs = store.get('myAlgs', {});   // id -> [algos ajoutés par l'utilisateur]
  const stats = store.get('stats', {});     // id -> {h, m}
  const settings = store.get('settings', { speed: 1, insp: false });
  const saveStatus = () => store.set('status', status);

  /* ---------- Données ---------- */
  const EO = [
    { id: 'eo-dot', set: 'oll', name: 'Point', group: '2-look : orienter les arêtes', algs: ["F R U R' U' F' f R U R' U' f'"], edgesOnly: true },
    { id: 'eo-l', set: 'oll', name: 'Petit L', group: '2-look : orienter les arêtes', algs: ["f R U R' U' f'"], edgesOnly: true },
    { id: 'eo-line', set: 'oll', name: 'Ligne', group: '2-look : orienter les arêtes', algs: ["F R U R' U' F'"], edgesOnly: true }
  ];
  const SETS = {
    f2l: { name: 'F2L', full: 'First Two Layers', list: F2L, desc: 'Paire coin + arête insérée dans son emplacement' },
    oll: { name: 'OLL', full: 'Orientation of the Last Layer', list: ALGS.OLL, desc: 'Rendre toute la face du haut jaune' },
    pll: { name: 'PLL', full: 'Permutation of the Last Layer', list: ALGS.PLL, desc: 'Placer les pièces de la dernière couche' }
  };
  const BYID = {};
  [...F2L, ...ALGS.OLL, ...ALGS.PLL, ...EO].forEach(c => { BYID[c.id] = c; });
  const allAlgs = cs => cs.algs.concat(myAlgs[cs.id] || []);
  const curAlg = cs => { const l = allAlgs(cs); return l.includes(algPick[cs.id]) ? algPick[cs.id] : l[0]; };
  // Reconnaissance du cas résolu par un algo saisi
  const keyCache = {};
  const caseKey = cs => keyCache[cs.id] || (keyCache[cs.id] = MATCH.keyOf(cs.algs[0], cs.set).key);
  function checkAlg(cs, alg) {
    const toks = RC.parse(alg);
    if (!toks.length) return { error: 'Je ne reconnais aucun mouvement. Exemple : R U R\' U\'' };
    const clean = RC.format(toks);
    if (allAlgs(cs).includes(clean)) return { error: 'Cet algo est déjà dans la liste.' };
    const r = MATCH.keyOf(clean, cs.set);
    if (r.error) return r;
    if (r.key === caseKey(cs)) return { ok: clean };
    const other = SETS[cs.set].list.find(c => caseKey(c) === r.key);
    return { error: other ? `Cet algo résout le cas <a href="#case/${other.id}">${esc(other.name)}</a>, pas celui-ci.` : 'Cet algo ne résout pas ce cas.' };
  }
  const playAlg = (cs, alg) => R3.withAUF(alg || curAlg(cs), cs.set);

  const diagCache = {};
  function diag(cs, alg) {
    alg = alg || curAlg(cs);
    const k = cs.id + '|' + alg;
    if (!diagCache[k]) {
      diagCache[k] = cs.edgesOnly ? R3.llSVG(alg, 'oll', { edgesOnly: true }) : R3.diagram(cs, alg);
    }
    return diagCache[k];
  }

  /* ---------- Icônes ---------- */
  const ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4.5" height="16" rx="1.2"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.2"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M5 5.5v13a1 1 0 0 0 1.6.8l8.7-6.5a1 1 0 0 0 0-1.6L6.6 4.7A1 1 0 0 0 5 5.5z"/><rect x="16.5" y="4.5" width="3" height="15" rx="1"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M19 5.5v13a1 1 0 0 1-1.6.8l-8.7-6.5a1 1 0 0 1 0-1.6l8.7-6.5A1 1 0 0 1 19 5.5z"/><rect x="4.5" y="4.5" width="3" height="15" rx="1"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path d="M12 4a8 8 0 1 1-7.4 5h2.2A6 6 0 1 0 12 6v3L7.5 5 12 1z"/></svg>'
  };

  /* ---------- Lecteur 3D réutilisable ---------- */
  let players = [];
  function killPlayers() { players.forEach(p => { p.stopDemo && p.stopDemo(); p.stop(); }); players = []; }
  function makePlayer(host, opts) {
    const p = new R3.Player(host, Object.assign({ speed: settings.speed }, opts));
    players.push(p);
    // mise à l'échelle selon la taille de la scène
    p.applyView = function () { this.root.style.transform = `scale(${this.scale || 1}) rotateX(${this.rx}deg) rotateY(${this.ry}deg)`; };
    requestAnimationFrame(() => { p.scale = Math.min(host.clientWidth, host.clientHeight) / 300; p.applyView(); });
    return p;
  }
  window.addEventListener('resize', () => players.forEach(p => { const h = p.host; p.scale = Math.min(h.clientWidth, h.clientHeight) / 300; p.applyView(); }));

  /* ---------- Routeur ---------- */
  const tabs = $$('#tabbar a');
  let rendered = null;
  function route() {
    const h = location.hash.slice(1) || 'home';
    const [page, arg] = h.split('/');
    if (page === 'case') { openCase(arg); return; }
    if (h === rendered && !overlay.hidden) { closeOverlay(); return; }
    rendered = h;
    closeOverlay();
    view.onclick = null;
    killPlayers();
    document.body.classList.remove('running');
    tabs.forEach(a => a.classList.toggle('on', a.dataset.tab === (page === 'fingers' ? 'notation' : page)));
    view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
    (PAGES[page] || PAGES.home)(arg);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ---------- Accueil ---------- */
  function counts(set) {
    const list = SETS[set].list; let l = 0, g = 0;
    list.forEach(c => { if (status[c.id] === 2) g++; else if (status[c.id] === 1) l++; });
    return { total: list.length, learned: g, learning: l };
  }
  const PAGES = {};
  PAGES.home = function () {
    const sc = ['f2l', 'oll', 'pll'].map(s => {
      const c = counts(s);
      return `<a class="setcard" href="#algs/${s}"><span class="eyebrow">${SETS[s].name}</span><b>${c.learned}<span class="mute" style="font-size:14px">/${c.total}</span></b>
        <div class="progress"><i style="width:${c.learned / c.total * 100}%"></i></div><small>${c.learning} en cours</small></a>`;
    }).join('');
    view.innerHTML = `
      <section class="hero">
        <div class="scene spin" id="heroCube"></div>
        <div class="eyebrow">Méthode Fridrich · CFOP</div>
        <h1>Tout se <span class="grad">rappeler</span>,<br>algo par algo.</h1>
        <p class="mute">Les 41 F2L, 57 OLL et 21 PLL, animés en 3D, plus la notation et des cartes de révision.</p>
      </section>
      <div class="group-title"><h3>Ma progression</h3><span>appris / total</span></div>
      <div class="setcards">${sc}</div>
      <div class="group-title"><h3>Parcours de remise à niveau</h3><span>dans l'ordre</span></div>
      <div class="path">
        <a class="step" href="#notation"><div><b>La notation</b><small>R, U, F, M, r, x, y… chaque mouvement animé</small></div><span class="chev">›</span></a>
        <a class="step" href="#fingers"><div><b>Les doigtés</b><small>Quel doigt pour U, U2, M2, F… et les enchaînements rapides</small></div><span class="chev">›</span></a>
        <a class="step" href="#train/sens"><div><b>Exercice : le sens des mouvements</b><small>R, L', D, B… trouve le bon sens sans réfléchir</small></div><span class="chev">›</span></a>
        <a class="step" href="#method"><div><b>La méthode CFOP</b><small>Croix, F2L, OLL, PLL : les principes et les astuces</small></div><span class="chev">›</span></a>
        <a class="step" href="#train/boucle"><div><b>Exercice : la croix en boucle</b><small>Petits mélanges qui s'enchaînent, chrono et croix la plus courte</small></div><span class="chev">›</span></a>
        <a class="step" href="#train/croix"><div><b>Exercice : croix et F2L</b><small>Un mélange, ton cube vérifié, puis la croix la plus courte et les paires</small></div><span class="chev">›</span></a>
        <a class="step" href="#algs/f2l"><div><b>F2L</b><small>Commence par les cas simples, puis les 41</small></div><span class="chev">›</span></a>
        <a class="step" href="#method/2look"><div><b>OLL et PLL en 2 temps</b><small>16 algos pour tout résoudre rapidement</small></div><span class="chev">›</span></a>
        <a class="step" href="#algs/pll"><div><b>Les 21 PLL</b><small>Le set complet, groupé par type</small></div><span class="chev">›</span></a>
        <a class="step" href="#algs/oll"><div><b>Les 57 OLL</b><small>Groupés par forme pour mieux mémoriser</small></div><span class="chev">›</span></a>
        <a class="step" href="#revise"><div><b>Révision</b><small>Cartes mémoire : reconnais le cas, retrouve l'algo</small></div><span class="chev">›</span></a>
      </div>`;
    const p = makePlayer($('#heroCube'), { rx: -26, ry: 0 });
    p.applyView = function () { this.root.style.transform = ''; this.root.style.setProperty('scale', this.scale || 1); };
    p.setCube(new RC.Cube().apply("U2 D2 F2 B2 L2 R2"));
    requestAnimationFrame(() => { p.scale = $('#heroCube').clientHeight / 300; p.root.style.scale = p.scale; });
  };

  /* ---------- Notation ---------- */
  const MOVE_INFO = {
    R: ['Face droite', 'La face de droite tourne dans le sens horaire (vue depuis la droite) : l\'avant monte vers le haut.'],
    L: ['Face gauche', 'La face de gauche tourne dans le sens horaire vue depuis la gauche : l\'avant descend vers le bas.'],
    U: ['Face du haut', 'Le dessus tourne dans le sens horaire vu d\'en haut : l\'avant part vers la gauche.'],
    D: ['Face du bas', 'Le dessous tourne dans le sens horaire vu d\'en dessous : l\'avant part vers la droite.'],
    F: ['Face avant', 'La face qui te regarde tourne dans le sens horaire.'],
    B: ['Face arrière', 'La face arrière tourne dans le sens horaire vue de derrière, donc dans le sens anti-horaire vue de face.'],
    M: ['Tranche du milieu', 'La tranche entre L et R. Elle tourne comme L : l\'avant descend.'],
    E: ['Tranche équatoriale', 'La tranche entre U et D. Elle tourne comme D : l\'avant part vers la droite.'],
    S: ['Tranche standing', 'La tranche entre F et B. Elle tourne comme F.'],
    r: ['R double (Rw)', 'R + la tranche du milieu ensemble : deux couches. S\'écrit aussi Rw.'],
    l: ['L double (Lw)', 'L + la tranche du milieu ensemble. S\'écrit aussi Lw.'],
    u: ['U double (Uw)', 'U + la tranche E ensemble.'],
    d: ['D double (Dw)', 'D + la tranche E ensemble.'],
    f: ['F double (Fw)', 'F + la tranche S ensemble.'],
    b: ['B double (Bw)', 'B + la tranche S ensemble.'],
    x: ['Rotation x', 'Tout le cube tourne comme R. Aucune couche ne bouge par rapport aux autres.'],
    y: ['Rotation y', 'Tout le cube tourne comme U. Utile pour changer de face avant.'],
    z: ['Rotation z', 'Tout le cube tourne comme F.']
  };
  const TRIGGERS = [
    ['Sexy move', "R U R' U'"], ['Sexy inverse', "U R U' R'"], ['Sledgehammer', "R' F R F'"], ['Hedgeslammer', "F R' F' R"],
    ['Sune', "R U R' U R U2 R'"], ['Anti-sune', "R U2 R' U' R U' R'"], ['Fat sexy', "r U R' U'"], ['Insertion F2L', "R U R'"], ['Insertion F2L (F)', "F' U' F"]
  ];
  let notationMove = 'R', notationMod = '';
  PAGES.notation = function () {
    const groups = [['Faces', 'RLUDFB'], ['Doubles couches', 'rludfb'], ['Tranches', 'MES'], ['Rotations du cube', 'xyz']];
    view.innerHTML = `
      <div class="head"><div><div class="eyebrow">Les bases</div><h1>Notation</h1></div></div>
      <div class="seg" style="margin-bottom:12px"><a href="#notation" class="on">Notation</a><a href="#fingers" class="">Doigtés</a></div>
      <div class="stage"><div class="scene" id="notCube"></div><span class="hint">glisse pour tourner</span></div>
      <div class="card" style="margin-top:12px">
        <div class="row" style="justify-content:space-between"><h2 id="mvTitle"></h2><div class="seg" id="mods" style="width:150px">
          <button data-mod="">X</button><button data-mod="'">X'</button><button data-mod="2">X2</button></div></div>
        <p class="desc" id="mvDesc"></p>
      </div>
      ${groups.map(([t, m]) => `<div class="group-title"><h3>${t}</h3></div><div class="movegrid">${m.split('').map(x => `<button class="mv" data-mv="${x}">${x}</button>`).join('')}</div>`).join('')}
      <div class="group-title"><h3>Les modificateurs</h3></div>
      <div class="card prose">
        <p><span class="kbd">R</span> sens horaire, quand tu regardes la face en question.</p>
        <p><span class="kbd">R'</span> (« R prime ») : sens anti-horaire.</p>
        <p><span class="kbd">R2</span> : demi-tour (le sens n'a pas d'importance).</p>
        <p><span class="kbd">r</span> ou <span class="kbd">Rw</span> : deux couches à la fois.</p>
        <p class="mute">Les parenthèses dans un algo, par exemple (R U R' U'), regroupent juste les mouvements qu'on enchaîne d'un seul geste.</p>
      </div>
      <div class="group-title"><h3>Triggers à connaître par cœur</h3><span>touche pour voir</span></div>
      <div id="trigs">${TRIGGERS.map(([n, a], i) => `<button class="trig" data-trig="${i}"><b>${n}</b><span class="algtext">${a}</span></button>`).join('')}</div>
      <a class="step" href="#train/sens" style="margin-top:14px"><div><b>S'entraîner au sens des mouvements</b><small>Quiz : le cube tourne, tu trouves le mouvement</small></div><span class="chev">›</span></a>
      <a class="step" href="#fingers" style="margin-top:8px"><div><b>Et avec quels doigts ?</b><small>Les doigtés pour exécuter tout ça vite</small></div><span class="chev">›</span></a>`;
    const p = makePlayer($('#notCube'), { rx: -24, ry: -34, speed: 0.8 });
    const show = () => {
      const mv = notationMove + notationMod;
      $$('.mv').forEach(b => b.classList.toggle('on', b.dataset.mv === notationMove));
      $$('#mods button').forEach(b => { b.classList.toggle('on', b.dataset.mod === notationMod); b.textContent = notationMove + b.dataset.mod; });
      $$('.trig').forEach(b => b.classList.remove('on'));
      const [t, d] = MOVE_INFO[notationMove];
      $('#mvTitle').innerHTML = `<span class="grad">${mv}</span> · ${t}`;
      $('#mvDesc').textContent = d + (notationMod === "'" ? ' Ici en sens inverse (anti-horaire).' : notationMod === '2' ? ' Ici un demi-tour (180°).' : '');
      p.demo(mv);
    };
    view.onclick = e => {
      const mv = e.target.closest('[data-mv]'), mod = e.target.closest('[data-mod]'), tr = e.target.closest('[data-trig]');
      if (mv) { notationMove = mv.dataset.mv; show(); }
      if (mod) { notationMod = mod.dataset.mod; show(); }
      if (tr) {
        const [n, a] = TRIGGERS[+tr.dataset.trig];
        p.stopDemo();
        $$('.trig').forEach(b => b.classList.toggle('on', b === tr));
        $('#mvTitle').innerHTML = `<span class="grad">${n}</span>`;
        $('#mvDesc').textContent = a + ' — joué depuis un cube résolu.';
        p.tokens = RC.parse(a); p.caseCube = new RC.Cube(); p.reset(); p.play();
        p.opts.onEnd = () => setTimeout(() => { if ($('.trig.on') === tr) { p.reset(); p.play(); } }, 900);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    show();
  };

  /* ---------- Doigtés (fingertricks) ---------- */
  // doigt -> [nom complet, nom court, main]
  const FG = {
    wR: ['Poignet droit', 'Poignet D', 'd'], wL: ['Poignet gauche', 'Poignet G', 'g'], wB: ['Les deux mains', '2 mains', 'b'],
    iR: ['Index droit', 'Index D', 'd'], iL: ['Index gauche', 'Index G', 'g'],
    iiR: ['Index puis majeur droits', '2 doigts D', 'd'], tR: ['Pouce droit', 'Pouce D', 'd'],
    rL: ['Annulaire gauche', 'Annul. G', 'g'], rR: ['Annulaire droit', 'Annul. D', 'd'], rrL: ['Annulaire puis majeur gauches', '2 doigts G', 'g']
  };
  const FMOVES = [
    ['R', 'R', 'wR', 'Le poignet droit tourne vers le haut. Les doigts ne lâchent pas le cube : pouce devant, doigts derrière.'],
    ["R'", "R'", 'wR', 'Le poignet droit tourne vers le bas.'],
    ['R2', 'R2', 'wR', 'Un seul grand mouvement de poignet. Le sens n\'a pas d\'importance : prends celui qui te laisse dans la bonne prise pour la suite.'],
    ["L L'", "L'", 'wL', 'Pareil avec le poignet gauche : L\' fait monter l\'avant, L le fait descendre.'],
    ['U', 'U', 'iR', 'L\'index droit pousse le coin avant-droit du dessus vers la gauche, d\'un petit coup sec (<i>flick</i>). Le poignet ne bouge pas.'],
    ["U'", "U'", 'iL', 'L\'index gauche pousse le coin avant-gauche du dessus vers la droite.'],
    ['U2', 'U2', 'iiR', '<b>Double flick</b> : l\'index pousse, le majeur enchaîne aussitôt. Ça marche aussi avec l\'index puis le majeur gauches (même résultat). Prends la main qui est libre.'],
    ['F', 'F', 'iR', 'L\'index droit, posé sur le côté droit de la face avant, la tire vers le bas.'],
    ["F'", "F'", 'iL', 'L\'index gauche tire vers le bas le côté gauche de la face avant. Autre option : le pouce droit pousse vers le haut le côté droit.'],
    ['D', 'D', 'rL', 'L\'annulaire gauche, à l\'arrière de la couche du bas, la tire vers la gauche.'],
    ["D'", "D'", 'rR', 'L\'annulaire droit, à l\'arrière de la couche du bas, la tire vers la droite.'],
    ["M'", "M'", 'rL', 'L\'annulaire gauche, en bas à l\'arrière de la tranche du milieu, la tire vers le bas : l\'avant de la tranche monte. Les paumes tiennent R et L.'],
    ['M', 'M', 'rL', 'L\'autre sens : l\'annulaire pousse la tranche vers le haut par l\'arrière, ou un pouce la tire vers le bas par l\'avant. Moins naturel que M\'.'],
    ['M2', 'M2', 'rrL', 'Double flick à l\'arrière : annulaire puis majeur gauches. Le sens n\'a pas d\'importance. C\'est le geste des U, H et Z perms.'],
    ["r r'", 'r', 'wR', 'Comme R, au poignet, en prenant les deux couches de droite.'],
    ["B B'", 'B', 'rR', 'Rares en CFOP. L\'annulaire droit pousse vers le haut (B) ou tire vers le bas (B\') le côté droit de la face arrière.'],
    ['x y', 'y', 'wB', 'Rotations du cube : à éviter. Une rotation coûte autant que 2 ou 3 mouvements. Mieux vaut un U ou un algo sans rotation.']
  ];
  const FTRIGS = [
    ['Sexy move', "R U R' U'", 'wR iR wR iL'],
    ['Insertion', "U R U' R'", 'iR wR iL wR'],
    ['Paire', "R U' R'", 'wR iL wR'],
    ['Sune', "R U R' U R U2 R'", 'wR iR wR iR wR iiR wR'],
    ['Anti-sune', "R U2 R' U' R U' R'", 'wR iiR wR iL wR iL wR'],
    ['Sledgehammer', "R' F R F'", 'wR iR wR iL'],
    ['OLL 45', "F R U R' U' F'", 'iR wR iR wR iL iL'],
    ['Ua perm', "M2 U M U2 M' U M2", 'rrL iR rL iiR rL iR rrL'],
    ['H perm', "M2 U M2 U2 M2 U M2", 'rrL iR rrL iiR rrL iR rrL'],
    ['T perm', "R U R' U' R' F R2 U' R' U' R U R' F'", 'wR iR wR iL wR iR wR iL wR iL wR iR wR iL']
  ];
  const fgTag = k => `<span class="fg ${FG[k][2]}">${FG[k][1]}</span>`;
  PAGES.fingers = function () {
    view.innerHTML = `
      <div class="head"><div><div class="eyebrow">Aller plus vite</div><h1>Doigtés</h1></div></div>
      <div class="seg" style="margin-bottom:12px"><a href="#notation" class="">Notation</a><a href="#fingers" class="on">Doigtés</a></div>
      <p class="mute" style="margin-top:-4px">Quel doigt pour quel mouvement. Le but : enchaîner sans jamais lâcher ni repositionner le cube.</p>
      <div class="stage"><div class="scene" id="fgCube"></div><span class="hint">glisse pour tourner</span></div>
      <div class="card" style="margin-top:12px"><h2 id="fgTitle"></h2><div id="fgSeq" class="fgseq"></div><p class="desc" id="fgDesc"></p></div>

      <div class="group-title"><h3>La prise de base</h3></div>
      <div class="card prose">
        <ul>
          <li><b>Pouces</b> sur la face avant, vers le milieu/bas.</li>
          <li><b>Index</b> posés sur le dessus, près des coins avant : ce sont eux qui font les U.</li>
          <li><b>Majeurs, annulaires</b> derrière le cube : ils tiennent et font les D, les M et les doubles flicks.</li>
          <li><b>R et L se font au poignet</b>, pas en tournant le bras ni en lâchant la face.</li>
          <li>Tiens le cube <b>sans serrer</b> : une main crispée est lente et se fatigue vite.</li>
        </ul>
      </div>

      <div class="group-title"><h3>Chaque mouvement</h3><span>touche pour voir</span></div>
      <div id="fgMoves">${FMOVES.map((m, i) => `<button class="trig fgrow" data-fm="${i}"><b class="algtext">${m[0]}</b>${fgTag(m[2])}<span class="fgtxt">${m[3]}</span></button>`).join('')}</div>

      <div class="group-title"><h3>Les enchaînements</h3><span>doigt par doigt</span></div>
      <div id="fgTrigs">${FTRIGS.map((t, i) => `<button class="trig" data-ft="${i}"><b>${t[0]}</b><span class="algtext">${t[1]}</span></button>`).join('')}</div>

      <div class="group-title"><h3>Les règles pour être rapide</h3></div>
      <div class="card prose">
        <ul>
          <li><b>Après un R → U avec l'index droit. Après un R' → U' avec l'index gauche.</b> C'est la base du sexy move et de 80 % des algos.</li>
          <li><b>U2, M2, R2 : le sens n'a pas d'importance.</b> Choisis toujours le sens ou la main qui t'évite de te repositionner.</li>
          <li><b>Zéro « regrip »</b> : si tu dois repositionner tes mains au milieu d'un algo, cherche un autre doigté (ou une autre version de l'algo dans la liste).</li>
          <li><b>Évite les rotations</b> (y, x) : en F2L, un <span class="kbd">U</span> ou un algo avec <span class="kbd">F</span> est presque toujours plus rapide qu'un <span class="kbd">y</span>.</li>
          <li><b>Lent et fluide d'abord.</b> Exécute l'algo lentement, sans pause entre les mouvements ; la vitesse vient toute seule. Les pauses coûtent plus cher que des doigts lents.</li>
          <li><b>Par morceaux</b> : apprends les algos comme des triggers enchaînés (ex. T perm = sexy move + sledgehammer + …), pas mouvement par mouvement.</li>
          <li><b>Ne regarde pas tes mains</b> : pendant qu'un algo se fait « tout seul », tes yeux cherchent déjà la pièce suivante (<i>look-ahead</i>).</li>
          <li><b>Le cube compte</b> : un cube magnétique bien réglé et lubrifié rend les flicks beaucoup plus faciles.</li>
        </ul>
      </div>`;
    const p = makePlayer($('#fgCube'), { rx: -24, ry: -34, speed: 0.8 });
    const seq = $('#fgSeq');
    let labels = null;
    const drawSeq = () => {
      if (!labels) { seq.innerHTML = ''; return; }
      seq.innerHTML = p.tokens.map((t, i) => `<span class="fgtok ${i < p.index ? 'done' : ''} ${i === p.index && p.anim ? 'cur' : ''}"><b>${RC.tokStr(t)}</b>${fgTag(labels[i])}</span>`).join('');
    };
    p.opts.onStep = drawSeq;
    const origAnim = p.animate.bind(p);
    p.animate = (tok, cb) => { origAnim(tok, cb); drawSeq(); };
    const showMove = i => {
      const m = FMOVES[i];
      labels = null; p.opts.onEnd = null;
      $$('.trig').forEach(b => b.classList.toggle('on', b.dataset.fm === String(i)));
      $('#fgTitle').innerHTML = `<span class="grad">${m[0]}</span> · ${FG[m[2]][0]}`;
      $('#fgDesc').innerHTML = m[3];
      drawSeq();
      p.demo(m[1]);
    };
    view.onclick = e => {
      const fm = e.target.closest('[data-fm]'), ft = e.target.closest('[data-ft]');
      if (fm) { showMove(+fm.dataset.fm); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      if (ft) {
        const [n, a, l] = FTRIGS[+ft.dataset.ft];
        p.stopDemo();
        $$('.trig').forEach(b => b.classList.toggle('on', b === ft));
        $('#fgTitle').innerHTML = `<span class="grad">${n}</span>`;
        $('#fgDesc').textContent = 'Le doigt de chaque mouvement est indiqué dessous. Répète-le lentement en suivant les doigts, puis accélère.';
        labels = l.split(' ');
        p.tokens = RC.parse(a); p.caseCube = new RC.Cube(); p.reset(); p.play();
        p.opts.onEnd = () => setTimeout(() => { if ($('.trig.on') === ft) { p.reset(); p.play(); } }, 1100);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    showMove(0);
  };

  /* ---------- Méthode ---------- */
  PAGES.method = function (arg) {
    const mini = ids => `<div class="mini-cases">${ids.map(id => caseCard(BYID[id])).join('')}</div>`;
    view.innerHTML = `
      <div class="head"><div><div class="eyebrow">Fridrich</div><h1>La méthode CFOP</h1></div></div>
      <div class="prose">
        <p>CFOP résout le cube couche par couche en 4 étapes : <b>C</b>roix, <b>F</b>2L, <b>O</b>LL, <b>P</b>LL. Convention de l'app : <b>croix blanche en bas</b>, jaune en haut, vert devant, orange à droite.</p>

        <h2>1. La croix <span class="mute" style="font-size:14px">(intuitive)</span></h2>
        <p>Place les 4 arêtes blanches autour du centre blanc, chacune alignée avec son centre de côté.</p>
        <ul>
          <li>Fais-la <b>directement en bas</b>, pas en haut puis retournée : tu gagnes du temps et tu vois mieux la suite.</li>
          <li>Avec jaune en haut et vert devant : <b>orange à droite, rouge à gauche</b>, bleu derrière. En faisant le tour vers la droite : vert → orange → bleu → rouge. (Blanc en haut et vert devant : c'est l'inverse, rouge à droite.)</li>
          <li>Pendant les 15 s d'inspection, planifie la croix entière (8 mouvements max, en général 5 à 6).</li>
          <li>Arête blanche en haut, blanc vers le haut : aligne-la avec son centre puis fais un demi-tour (ex. <span class="kbd">F2</span>).</li>
          <li>Arête en couche du milieu : un seul quart de tour la ramène en bas (ex. <span class="kbd">R'</span> ou <span class="kbd">F</span>), en faisant attention aux arêtes déjà placées.</li>
        </ul>

        <h2>2. F2L <span class="mute" style="font-size:14px">(41 cas)</span></h2>
        <p>On assemble un coin blanc et son arête du milieu en <b>paire</b>, puis on l'insère dans son emplacement (slot). 4 paires, et les deux premières couches sont faites.</p>
        <div class="tip">Les 3 insertions de base à connaître par cœur : <span class="kbd">R U R'</span>, <span class="kbd">F' U' F</span> et <span class="kbd">U R U' R'</span>. Presque tous les F2L s'y ramènent.</div>
        ${mini(['f2l1', 'f2l2', 'f2l3'])}
        <ul>
          <li>Cherche toujours la paire suivante pendant que tu insères la précédente (<i>look-ahead</i>).</li>
          <li>Évite les rotations du cube (<span class="kbd">y</span>) : utilise <span class="kbd">U</span> pour amener les pièces face à toi.</li>
          <li>Tous les algos de l'app sont donnés pour le slot <b>avant-droit</b>. Pour les autres slots, fais la symétrie ou une rotation.</li>
        </ul>

        <h2 id="twolook">3. OLL et PLL en 2 temps</h2>
        <p>Pour revenir vite au niveau, commence par la version « 2-look » : 10 algos pour l'OLL et 6 pour la PLL.</p>
        <h3>OLL étape 1 : faire la croix jaune (arêtes)</h3>
        ${mini(EO.map(e => e.id))}
        <h3>OLL étape 2 : orienter les coins</h3>
        <p class="mute">7 cas, une fois la croix jaune faite. Sune et Anti-sune sont les plus courants.</p>
        ${mini(['oll27', 'oll26', 'oll21', 'oll22', 'oll23', 'oll24', 'oll25'])}
        <h3>PLL étape 1 : placer les coins</h3>
        <p class="mute">Des « phares » (2 coins de même couleur sur une face) : place-les à gauche et fais le T-perm. Aucun phare : fais le Y-perm.</p>
        ${mini(['pllT', 'pllY'])}
        <h3>PLL étape 2 : placer les arêtes</h3>
        ${mini(['pllUa', 'pllUb', 'pllH', 'pllZ'])}

        <h2>4. OLL complète <span class="mute" style="font-size:14px">(57)</span> et PLL complète <span class="mute" style="font-size:14px">(21)</span></h2>
        <p>Ensuite, apprends la PLL complète en premier : 21 cas, très rentable. Puis l'OLL complète, groupe par groupe (les formes se ressemblent dans un même groupe).</p>
        <div class="row" style="gap:8px;margin-top:10px"><a class="btn primary" href="#algs/pll">Les 21 PLL</a><a class="btn" href="#algs/oll">Les 57 OLL</a></div>

        <h2>Conseils de pro</h2>
        <ul>
          <li><b>AUF</b> (Adjust U Face) : un <span class="kbd">U</span> avant ou après un algo pour l'aligner. Normal et indispensable.</li>
          <li>Apprends un algo avec les doigts : répète-le lentement 10 fois sans regarder, puis accélère.</li>
          <li>La vitesse vient de la fluidité (pas de pauses), pas de la vitesse des mains.</li>
          <li>Révise un peu chaque jour avec l'onglet <b>Révision</b> : ça marche mieux que de tout revoir d'un coup.</li>
        </ul>
      </div>`;
    if (arg === '2look') setTimeout(() => $('#twolook').scrollIntoView({ behavior: 'smooth' }), 50);
  };

  /* ---------- Liste d'algos ---------- */
  let filter = 'all';
  function caseCard(cs) {
    const s = status[cs.id] || 0;
    return `<a class="case s${s}" href="#case/${cs.id}"><span class="dot s${s}"></span>${diag(cs)}<b>${esc(cs.name.replace(' perm', ''))}</b></a>`;
  }
  PAGES.algs = function (set) {
    set = SETS[set] ? set : 'f2l';
    const S = SETS[set];
    const list = S.list.filter(c => filter === 'all' || (status[c.id] || 0) === +filter);
    const groups = [];
    list.forEach(c => { let g = groups.find(x => x.name === c.group); if (!g) groups.push(g = { name: c.group, items: [] }); g.items.push(c); });
    const c = counts(set);
    view.innerHTML = `
      <div class="head"><div><div class="eyebrow">${S.full}</div><h1>${S.name}</h1></div>
        <div style="text-align:right"><b style="font-size:20px">${c.learned}</b><span class="mute">/${c.total}</span><div class="mute" style="font-size:12px">appris</div></div></div>
      <div class="seg" style="margin-bottom:10px">${Object.keys(SETS).map(k => `<a href="#algs/${k}" class="${k === set ? 'on' : ''}">${SETS[k].name}</a>`).join('')}</div>
      <div class="chips">${[['all', 'Tous'], ['0', 'À apprendre'], ['1', 'En cours'], ['2', 'Appris']].map(([k, n]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
      <p class="mute" style="font-size:13px;margin-top:10px">${S.desc}. Touche un cas pour le voir en 3D.</p>
      ${groups.map(g => `<div class="group-title"><h3>${esc(g.name)}</h3><span>${g.items.length}</span></div><div class="grid">${g.items.map(caseCard).join('')}</div>`).join('') || '<p class="mute" style="text-align:center;margin-top:40px">Aucun cas dans ce filtre.</p>'}`;
    view.onclick = e => { const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; PAGES.algs(set); } };
  };

  /* ---------- Détail d'un cas ---------- */
  let overlayPlayer = null;
  function closeOverlay() {
    if (overlay.hidden) return;
    overlayPlayer && overlayPlayer.stop(); overlayPlayer = null;
    overlay.hidden = true; overlay.innerHTML = ''; view.style.visibility = '';
    document.body.style.overflow = '';
  }
  function siblings(cs) {
    if (cs.edgesOnly) return EO;
    return SETS[cs.set].list;
  }
  function openCase(id) {
    const cs = BYID[id];
    if (!cs) { location.hash = 'home'; return; }
    if (overlayPlayer) overlayPlayer.stop();
    if (!view.innerHTML) { rendered = cs.edgesOnly ? 'method' : 'algs/' + cs.set; PAGES[cs.edgesOnly ? 'method' : 'algs'](cs.set); }
    const sib = siblings(cs), idx = sib.indexOf(cs);
    const prev = sib[(idx - 1 + sib.length) % sib.length], next = sib[(idx + 1) % sib.length];
    const s = status[cs.id] || 0;
    overlay.hidden = false; setTimeout(() => { if (!overlay.hidden) view.style.visibility = 'hidden'; }, 350);
    document.body.style.overflow = 'hidden';
    overlay.innerHTML = `<div class="inner">
      <div class="topbar">
        <button class="back" data-act="close" aria-label="Retour">‹</button>
        <div style="text-align:center"><div class="eyebrow">${esc(cs.group)}</div><h2>${esc(cs.name)}</h2></div>
        <div class="row" style="gap:6px"><a class="back" href="#case/${prev.id}" aria-label="Précédent">‹‹</a><a class="back" href="#case/${next.id}" aria-label="Suivant">››</a></div>
      </div>
      <div class="stage" style="margin-top:10px">
        <div class="scene" id="caseCube"></div>
        <div class="mini">${diag(cs)}</div>
        <span class="hint">glisse · double-tap = recentrer</span>
        <button class="btn small speed" data-act="speed">${settings.speed}×</button>
      </div>
      <div class="controls">
        <button class="btn icon" data-act="reset" aria-label="Recommencer">${ICON.reset}</button>
        <button class="btn icon" data-act="prev" aria-label="Mouvement précédent">${ICON.prev}</button>
        <button class="btn icon big primary" data-act="play" aria-label="Lecture">${ICON.play}</button>
        <button class="btn icon" data-act="next" aria-label="Mouvement suivant">${ICON.next}</button>
        <button class="btn icon" data-act="end" aria-label="Fin" style="font-weight:800;font-size:13px">FIN</button>
      </div>
      <div class="alg" id="algTokens"></div>
      <div class="seg status3" style="margin-top:16px">
        ${['À apprendre', 'En cours', 'Appris'].map((n, i) => `<button data-st="${i}" class="s${i} ${s === i ? 'on' : ''}">${n}</button>`).join('')}
      </div>
      <div class="group-title"><h3>Algorithmes</h3><span>${allAlgs(cs).length > 1 ? 'choisis le tien' : ''}</span></div>
      <div class="alts" id="alts">${altsHTML(cs)}</div>
      ${cs.edgesOnly ? '' : `<details class="myalg"><summary>＋ J'utilise un autre algo</summary>
        <form id="myAlgForm"><input id="myAlgIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ex. R U R' U' R' F R F'">
        <button class="btn primary small" type="submit">Ajouter</button></form>
        <div class="mute" id="myAlgMsg" style="font-size:13px;margin-top:6px">Tape l'algo que tu as appris : je vérifie qu'il résout bien ce cas (l'AUF au début ou à la fin n'a pas d'importance).</div>
      </details>`}
      ${tipFor(cs)}
    </div>`;
    overlay.scrollTop = 0;
    const host = $('#caseCube');
    const p = new R3.Player(host, { speed: settings.speed, mask: R3.maskFor(cs.set), rx: cs.set === 'f2l' ? -26 : -40, ry: -34 });
    p.applyView = function () { this.root.style.transform = `scale(${this.scale || 1}) rotateX(${this.rx}deg) rotateY(${this.ry}deg)`; };
    p.scale = Math.min(host.clientWidth, host.clientHeight) / 300; p.applyView();
    overlayPlayer = p;
    const tokEl = $('#algTokens');
    const renderTokens = () => {
      tokEl.innerHTML = p.tokens.map((t, i) => `<span class="${i < p.index ? 'done' : ''} ${p.anim && i === p.index ? 'cur' : ''}">${RC.tokStr(t)}</span>`).join('');
    };
    p.opts.onStep = renderTokens;
    const playBtn = $('[data-act=play]', overlay);
    p.onPlay = on => { playBtn.innerHTML = on ? ICON.pause : ICON.play; };
    const origAnim = p.animate.bind(p);
    p.animate = (tok, cb) => { origAnim(tok, cb); renderTokens(); };
    p.load(playAlg(cs));
    setTimeout(() => { if (overlayPlayer === p) p.play(); }, 500);

    function refreshAlgs() {
      $('#alts', overlay).innerHTML = altsHTML(cs);
      $('.mini', overlay).innerHTML = diag(cs);
      const card = view.querySelector(`a[href="#case/${cs.id}"]`);
      if (card) card.outerHTML = caseCard(cs);
      p.load(playAlg(cs)); setTimeout(() => p.play(), 250);
    }
    const form = $('#myAlgForm', overlay);
    if (form) form.onsubmit = e => {
      e.preventDefault();
      const inp = $('#myAlgIn', overlay), msg = $('#myAlgMsg', overlay);
      const r = checkAlg(cs, inp.value);
      if (r.error) { msg.innerHTML = '✗ ' + r.error; msg.className = 'bad'; return; }
      (myAlgs[cs.id] = myAlgs[cs.id] || []).push(r.ok); store.set('myAlgs', myAlgs);
      algPick[cs.id] = r.ok; store.set('algPick', algPick);
      inp.value = ''; msg.innerHTML = '✓ Ajouté et sélectionné : c\'est maintenant ton algo pour ce cas (aussi en révision).'; msg.className = 'good';
      inp.blur();
      refreshAlgs();
    };
    overlay.onclick = e => {
      const del = e.target.closest('[data-del]');
      if (del) {
        e.preventDefault(); e.stopPropagation();
        const a = del.dataset.del;
        myAlgs[cs.id] = (myAlgs[cs.id] || []).filter(x => x !== a);
        if (!myAlgs[cs.id].length) delete myAlgs[cs.id];
        store.set('myAlgs', myAlgs);
        if (algPick[cs.id] === a) { delete algPick[cs.id]; store.set('algPick', algPick); }
        refreshAlgs();
        return;
      }
      const b = e.target.closest('[data-act],[data-st],[data-alt]');
      if (!b) return;
      if (b.dataset.st) {
        status[cs.id] = +b.dataset.st; saveStatus();
        $$('[data-st]', overlay).forEach(x => x.classList.toggle('on', x === b));
        const card = view.querySelector(`a[href="#case/${cs.id}"]`);
        if (card) card.outerHTML = caseCard(cs);
        return;
      }
      if (b.dataset.alt) {
        algPick[cs.id] = b.dataset.alt; store.set('algPick', algPick);
        refreshAlgs();
        return;
      }
      switch (b.dataset.act) {
        case 'close': location.hash = rendered || ('algs/' + cs.set); break;
        case 'play': p.playing ? p.pause() : p.play(); break;
        case 'next': p.pause(); p.stepFwd(); break;
        case 'prev': p.pause(); p.stepBack(); break;
        case 'reset': p.reset(); break;
        case 'end': p.pause(); p.stop(); p.index = p.tokens.length; p.setCube(p.caseCube.clone().apply(p.tokens)); renderTokens(); break;
        case 'speed': {
          const sp = [0.5, 1, 1.5, 2]; settings.speed = sp[(sp.indexOf(settings.speed) + 1) % sp.length];
          store.set('settings', settings); p.opts.speed = settings.speed; b.textContent = settings.speed + '×'; break;
        }
      }
    };
  }
  function altsHTML(cs) {
    const mine = myAlgs[cs.id] || [], cur = curAlg(cs);
    return allAlgs(cs).map((a, i) => `<button class="alt ${a === cur ? 'on' : ''}" data-alt="${esc(a)}"><i></i>
      <span class="algtext">${esc(R3.withAUF(a, cs.set))}</span>
      ${mine.includes(a) ? `<span class="tag">perso</span><span class="del" data-del="${esc(a)}" aria-label="Supprimer">×</span>` : i === 0 && cs.algs.length > 1 ? '<span class="tag top">le + utilisé</span>' : ''}</button>`).join('');
  }
  function tipFor(cs) {
    let t = '';
    if (cs.set === 'f2l') t = 'Le cas est montré pour l\'emplacement <b>avant-droit</b>. Seules la croix, les paires déjà faites et les 2 pièces à insérer sont en couleur.';
    if (cs.set === 'oll') t = cs.edgesOnly ? 'Seules les arêtes comptent à cette étape : les coins sont grisés.' : 'Seul le jaune compte : repère la forme jaune sur le dessus et les côtés.';
    if (cs.set === 'pll') t = 'Les flèches montrent où va chaque pièce. Repère les « phares » (2 coins de même couleur sur une face) et les barres de 3.';
    return t ? `<div class="tip" style="margin-top:18px">${t}</div>` : '';
  }

  /* ---------- Révision (cartes mémoire) ---------- */
  const rev = { sets: store.get('revSets', ['pll']), only: store.get('revOnly', 'all'), cur: null, auf: 0, shown: false, good: 0, bad: 0, t0: 0 };
  function pool() {
    let list = [];
    rev.sets.forEach(s => { list = list.concat(SETS[s].list); });
    if (rev.only !== 'all') list = list.filter(c => String(status[c.id] || 0) === rev.only);
    return list;
  }
  function pick() {
    const list = pool(); if (!list.length) return null;
    const w = list.map(c => { const st = stats[c.id] || { h: 0, m: 0 }; return Math.max(0.25, 1 + st.m * 1.5 - st.h * 0.4) * (status[c.id] === 2 ? 0.6 : 1); });
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) { if (list[i] === rev.cur && list.length > 1) return pick(); return list[i]; } }
    return list[list.length - 1];
  }
  PAGES.revise = function () {
    view.innerHTML = `
      <div class="head"><div><div class="eyebrow">Cartes mémoire</div><h1>Révision</h1></div>
        <div class="counter"><span style="color:var(--ok)">✓ ${rev.good}</span><span style="color:var(--bad)">✗ ${rev.bad}</span></div></div>
      <div class="chips" style="margin-bottom:8px">${Object.keys(SETS).map(k => `<button class="chip ${rev.sets.includes(k) ? 'on' : ''}" data-rs="${k}">${SETS[k].name}</button>`).join('')}
        <span style="width:8px"></span>
        ${[['all', 'Tous'], ['1', 'En cours'], ['2', 'Appris'], ['0', 'À apprendre']].map(([k, n]) => `<button class="chip ${rev.only === k ? 'on' : ''}" data-ro="${k}">${n}</button>`).join('')}</div>
      <div id="flash"></div>`;
    view.onclick = e => {
      const rs = e.target.closest('[data-rs]'), ro = e.target.closest('[data-ro]'), act = e.target.closest('[data-ract]');
      if (rs) { const k = rs.dataset.rs; rev.sets = rev.sets.includes(k) ? rev.sets.filter(x => x !== k) : rev.sets.concat(k); if (!rev.sets.length) rev.sets = [k]; store.set('revSets', rev.sets); rev.cur = null; PAGES.revise(); }
      if (ro) { rev.only = ro.dataset.ro; store.set('revOnly', rev.only); rev.cur = null; PAGES.revise(); }
      if (act) {
        const a = act.dataset.ract;
        if (a === 'show') { rev.shown = true; drawFlash(); }
        if (a === 'good' || a === 'bad') {
          const st = stats[rev.cur.id] = stats[rev.cur.id] || { h: 0, m: 0 };
          if (a === 'good') { st.h++; rev.good++; } else { st.m++; rev.bad++; }
          if (a === 'bad' && (status[rev.cur.id] || 0) === 2) { status[rev.cur.id] = 1; saveStatus(); }
          if (a === 'good' && st.h >= 3 && st.h > st.m * 2 && (status[rev.cur.id] || 0) < 2) { status[rev.cur.id] = 2; saveStatus(); }
          store.set('stats', stats);
          $('.counter').innerHTML = `<span style="color:var(--ok)">✓ ${rev.good}</span><span style="color:var(--bad)">✗ ${rev.bad}</span>`;
          rev.cur = null; drawFlash();
        }
      }
    };
    drawFlash();
  };
  function drawFlash() {
    killPlayers();
    const el = $('#flash'); if (!el) return;
    if (!rev.cur) { rev.cur = pick(); rev.shown = false; rev.auf = rev.cur && rev.cur.set !== 'f2l' ? (Math.random() * 4) | 0 : 0; rev.t0 = performance.now(); }
    const cs = rev.cur;
    if (!cs) { el.innerHTML = '<div class="card flash"><p>Aucun cas à réviser avec ces filtres.</p><p class="mute">Marque des cas « En cours » dans l\'onglet Algos, ou choisis « Tous ».</p></div>'; return; }
    const alg = playAlg(cs);
    const cube = R3.caseCube(alg); if (rev.auf) cube.turn({ base: 'U', q: rev.auf });
    const svg = cs.set === 'f2l' ? R3.isoSVG(cube, R3.f2lMask) : R3.llSVG(null, cs.set, { cube, arrows: false });
    const aufStr = ['', "U'", 'U2', 'U'][rev.auf];
    el.innerHTML = `<div class="card flash">
      <div class="eyebrow">${SETS[cs.set].name} · ${rev.shown ? esc(cs.group) : 'quel est ce cas ?'}</div>
      <div class="big-diag">${svg}</div>
      ${rev.shown ? `<div class="reveal stack">
          <h2>${esc(cs.name)}</h2>
          <div class="algtext" style="font-size:18px">${aufStr ? `<span class="mute">(${aufStr})</span> ` : ''}${esc(alg)}</div>
          <div class="stage"><div class="scene" id="revCube" style="height:230px"></div></div>
          <div class="answer-btns"><button class="btn bad" data-ract="bad">✗ À revoir</button><button class="btn good" data-ract="good">✓ Je savais</button></div>
        </div>` : `<p class="mute">Retrouve l'algo dans ta tête (ou avec ton cube), puis vérifie.</p>
        <button class="btn primary" style="width:100%;margin-top:8px" data-ract="show">Voir la solution</button>`}
    </div>`;
    if (rev.shown) {
      const host = $('#revCube');
      const p = makePlayer(host, { mask: R3.maskFor(cs.set), rx: cs.set === 'f2l' ? -26 : -40, ry: -34 });
      p.load(alg); setTimeout(() => p.play(), 400);
      p.opts.onEnd = () => setTimeout(() => { if (players.includes(p)) { p.reset(); setTimeout(() => players.includes(p) && p.play(), 600); } }, 1200);
    }
  }

  /* ---------- Exercices ---------- */
  // ce que fait chaque mouvement, vu de face (cube tenu jaune en haut, vert devant)
  const DIR = {
    R: ['↑', 'l\'avant monte'], "R'": ['↓', 'l\'avant descend'],
    L: ['↓', 'l\'avant descend'], "L'": ['↑', 'l\'avant monte'],
    U: ['←', 'l\'avant part à gauche'], "U'": ['→', 'l\'avant part à droite'],
    D: ['→', 'l\'avant part à droite'], "D'": ['←', 'l\'avant part à gauche'],
    F: ['↻', 'le haut part à droite'], "F'": ['↺', 'le haut part à gauche'],
    B: ['↺', 'le haut part à gauche (vu de face)'], "B'": ['↻', 'le haut part à droite (vu de face)']
  };
  const DQ = { faces: store.get('dqFaces', 'RLUDFB'), cur: null, good: 0, bad: 0, done: false, len: store.get('dqLen', 3), seq: null, shown: false };
  const TR = { scr: RC.scramble(20), pick: 0, res: null, show: store.get('trShow', { check: false, sol: false }) };

  PAGES.train = function (arg) {
    const sub = ['croix', 'boucle'].includes(arg) ? arg : 'sens';
    view.innerHTML = `
      <div class="head hide-run"><div><div class="eyebrow">Entraînement</div><h1>Exercices</h1></div></div>
      <div class="seg hide-run" style="margin-bottom:12px"><a href="#train/sens" class="${sub === 'sens' ? 'on' : ''}">Sens des coups</a><a href="#train/boucle" class="${sub === 'boucle' ? 'on' : ''}">Croix en boucle</a><a href="#train/croix" class="${sub === 'croix' ? 'on' : ''}">Croix + F2L</a></div>
      <div id="trBody"></div>`;
    ({ sens: trainDirs, croix: trainCross, boucle: trainLoop })[sub]($('#trBody'));
  };

  /* --- Sens des mouvements --- */
  function trainDirs(box) {
    const faces = 'RLUDFB'.split('');
    box.innerHTML = `
      <div class="card prose">
        <p style="margin-top:0"><b>La règle :</b> une lettre seule = sens des aiguilles d'une montre <b>quand tu regardes cette face-là en face</b>. Avec ' (prime) = dans l'autre sens.</p>
        <p>C'est pour ça que les faces opposées semblent tourner « à l'envers » : R et L, U et D, F et B tournent dans des sens opposés quand tu regardes le cube de face.</p>
        <div class="dirtable">${faces.map(f => `<div class="dirpair">
          <div><b>${f}</b><span class="arr">${DIR[f][0]}</span><small>${DIR[f][1]}</small></div>
          <div><b>${f}'</b><span class="arr">${DIR[f + "'"][0]}</span><small>${DIR[f + "'"][1]}</small></div></div>`).join('')}</div>
        <p class="tip">Astuce : <b>R et L' vont dans le même sens</b> (l'avant monte), comme <b>U et D'</b> (l'avant part à gauche) et <b>F et B'</b>. Si tu connais R, U et F, l'opposé est juste « l'inverse ».</p>
      </div>

      <div class="group-title"><h3>1. Quel mouvement ?</h3><span>regarde et trouve</span></div>
      <div class="chips" id="dqFaces">${faces.map(f => `<button class="chip ${DQ.faces.includes(f) ? 'on' : ''}" data-face="${f}">${f}</button>`).join('')}
        <button class="chip" data-face="hard">Les pièges : L D B</button><button class="chip" data-face="all">Tout</button></div>
      <div class="stage" style="margin-top:10px"><div class="scene" id="dqCube"></div><span class="hint">glisse pour tourner</span>
        <div class="dqscore" id="dqScore"></div></div>
      <div class="dqfeed" id="dqFeed">Le cube fait un mouvement en boucle. Lequel ?</div>
      <div class="movegrid dqgrid">${faces.map(f => `<button class="mv" data-ans="${f}">${f}</button>`).join('')}${faces.map(f => `<button class="mv" data-ans="${f}'">${f}'</button>`).join('')}</div>
      <div class="row" style="justify-content:center;margin-top:10px"><button class="btn primary" data-dq="next">Mouvement suivant</button></div>

      <div class="group-title"><h3>2. Sur ton vrai cube</h3><span>fais-le, puis vérifie</span></div>
      <div class="card stack">
        <p class="mute" style="margin:0">Pars d'un cube <b>résolu</b>, <b>jaune en haut, vert devant</b>. Fais ces mouvements, puis touche « Vérifier » et compare.</p>
        <div class="seg" id="dqLen">${[1, 3, 5, 8].map(n => `<button data-len="${n}" class="${DQ.len === n ? 'on' : ''}">${n} coup${n > 1 ? 's' : ''}</button>`).join('')}</div>
        <div class="bigmoves" id="dqSeq"></div>
        <div class="row" style="justify-content:center"><button class="btn" data-dq="newseq">Autre</button><button class="btn primary" data-dq="show">Vérifier</button></div>
        <div id="dqRes" hidden>
          <div class="stage"><div class="scene" id="dqCube2"></div><span class="hint">glisse pour tourner</span></div>
          <p class="mute" style="text-align:center;margin:8px 0 4px">Toutes les faces (patron) :</p>
          <div id="dqNet" class="netbox"></div>
        </div>
      </div>`;
    const p = makePlayer($('#dqCube'), { rx: -24, ry: -34, speed: 0.7 });
    let loopId = 0;
    const loopMove = mv => {
      const id = ++loopId;
      const once = () => {
        if (id !== loopId || !players.includes(p)) return;
        p.tokens = RC.parse(mv); p.caseCube = new RC.Cube(); p.index = 0; p.setCube(p.caseCube);
        setTimeout(() => { if (id === loopId) p.stepFwd(() => setTimeout(once, 1100)); }, 450);
      };
      once();
    };
    const drawScore = () => { $('#dqScore').innerHTML = `<span class="good">✓ ${DQ.good}</span> <span class="bad">✗ ${DQ.bad}</span>`; };
    const newQ = () => {
      const pool = [];
      DQ.faces.split('').forEach(f => pool.push(f, f + "'"));
      let mv; do { mv = pool[(Math.random() * pool.length) | 0]; } while (pool.length > 1 && mv === DQ.cur);
      DQ.cur = mv; DQ.done = false;
      $$('[data-ans]').forEach(b => { b.className = 'mv'; b.disabled = !DQ.faces.includes(b.dataset.ans[0]); });
      $('#dqFeed').innerHTML = 'Le cube fait un mouvement en boucle. Lequel ?';
      $('#dqFeed').className = 'dqfeed';
      loopMove(mv);
    };
    const answer = a => {
      if (DQ.done) return;
      const ok = a === DQ.cur;
      const btn = $(`[data-ans="${a}"]`);
      if (ok) {
        DQ.done = true; DQ.good++;
        btn.classList.add('ok');
        $('#dqFeed').innerHTML = `✓ Oui, <b>${DQ.cur}</b> : ${DIR[DQ.cur][1]} ${DIR[DQ.cur][0]}`;
        $('#dqFeed').className = 'dqfeed good';
        setTimeout(() => { if (DQ.done && $('#dqFeed')) newQ(); }, 1600);
      } else {
        DQ.bad++;
        btn.classList.add('ko');
        $('#dqFeed').innerHTML = `✗ Non, <b>${a}</b> ferait : ${DIR[a][1]} ${DIR[a][0]}. Regarde bien et réessaie.`;
        $('#dqFeed').className = 'dqfeed bad';
      }
      drawScore();
    };
    // exercice 2
    let p2 = null;
    const newSeq = () => {
      const pool = []; DQ.faces.split('').forEach(f => pool.push(f, f + "'"));
      if (DQ.len > 1) DQ.faces.split('').forEach(f => pool.push(f + '2'));
      const out = [];
      while (out.length < DQ.len) {
        const m = pool[(Math.random() * pool.length) | 0];
        if (out.length && out[out.length - 1][0] === m[0]) continue;
        out.push(m);
      }
      DQ.seq = out; DQ.shown = false;
      $('#dqSeq').innerHTML = out.map(m => `<span><b>${m}</b><small>${DIR[m] ? DIR[m][0] : '½'}</small></span>`).join('');
      $('#dqRes').hidden = true;
    };
    const showSeq = () => {
      $('#dqRes').hidden = false;
      const alg = DQ.seq.join(' ');
      $('#dqNet').innerHTML = netSVG(alg);
      if (!p2) p2 = makePlayer($('#dqCube2'), { rx: -24, ry: -34, speed: 0.8 });
      requestAnimationFrame(() => { p2.scale = Math.min(p2.host.clientWidth, p2.host.clientHeight) / 300; p2.applyView(); });
      p2.tokens = RC.parse(alg); p2.caseCube = new RC.Cube(); p2.reset(); setTimeout(() => p2.play(), 300);
      $('#dqRes').scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    view.onclick = e => {
      const f = e.target.closest('[data-face]'), a = e.target.closest('[data-ans]'), d = e.target.closest('[data-dq]'), l = e.target.closest('[data-len]');
      if (f) {
        const v = f.dataset.face;
        if (v === 'hard') DQ.faces = 'LDB'; else if (v === 'all') DQ.faces = 'RLUDFB';
        else if (DQ.faces.includes(v)) { if (DQ.faces.length > 1) DQ.faces = DQ.faces.replace(v, ''); }
        else DQ.faces = 'RLUDFB'.split('').filter(x => DQ.faces.includes(x) || x === v).join('');
        store.set('dqFaces', DQ.faces);
        $$('#dqFaces [data-face]').forEach(b => b.classList.toggle('on', b.dataset.face.length === 1 && DQ.faces.includes(b.dataset.face)));
        newQ(); newSeq();
      }
      if (a && !a.disabled) answer(a.dataset.ans);
      if (l) { DQ.len = +l.dataset.len; store.set('dqLen', DQ.len); $$('#dqLen button').forEach(b => b.classList.toggle('on', b === l)); newSeq(); }
      if (d) {
        if (d.dataset.dq === 'next') newQ();
        if (d.dataset.dq === 'newseq') newSeq();
        if (d.dataset.dq === 'show') showSeq();
      }
    };
    drawScore(); newQ(); newSeq();
  }

  /* --- Croix et F2L --- */
  function trainSolve() {
    const c = new RC.Cube().apply(TR.scr);
    const cross = SOLVE.solveCross(c, 3);
    if (TR.pick >= cross.sols.length) TR.pick = 0;
    const ct = cross.sols[TR.pick];
    const f2l = SOLVE.solveF2L(c.clone().apply(ct), F2L, curAlg);
    const segs = [{ kind: 'cross', title: 'La croix blanche', toks: ct }];
    f2l.steps.forEach(s => segs.push({ kind: 'pair', title: 'Paire ' + s.pair, toks: s.toks, step: s }));
    let i = 0;
    segs.forEach(s => { s.from = i; i += s.toks.length; });
    TR.res = { cross, segs, all: segs.reduce((a, s) => a.concat(s.toks), []), failed: f2l.failed, start: c };
  }
  const nMoves = toks => toks.filter(t => !'xyz'.includes(t.base)).length;
  function trainCross(box) {
    if (!TR.res) trainSolve();
    const R = TR.res;
    const crossSteps = SOLVE.crossSteps(R.start, R.segs[0].toks);
    const tokHTML = seg => seg.toks.map((t, k) => `<span data-gi="${seg.from + k}" class="${'xyz'.includes(t.base) ? 'rot' : ''}">${RC.tokStr(t)}</span>`).join('');
    box.innerHTML = `
      <div class="card stack">
        <p class="mute" style="margin:0"><b>1.</b> Prends un cube <b>résolu</b>, <b>jaune en haut, vert devant</b>. <b>2.</b> Fais ce mélange :</p>
        <div class="bigmoves scr">${RC.parse(TR.scr).map(t => `<span><b>${RC.tokStr(t)}</b></span>`).join('')}</div>
        <div class="row" style="justify-content:center;flex-wrap:wrap">
          <button class="btn" data-tr="new">Nouveau mélange</button>
          <button class="btn ${TR.show.check ? '' : 'primary'}" data-tr="check">${TR.show.check ? 'Cacher' : 'Vérifier mon cube'}</button>
        </div>
      </div>
      <details class="card prose crosstips" style="margin-top:12px"><summary><b>💡 Astuces pour faire la croix facilement</b></summary>
        <ol>
          <li><b>Pense « entre elles », pas « avec les centres ».</b> Blanc en bas, vert devant : l'arête blanc-<b>orange</b> va à droite de blanc-vert, blanc-<b>bleu</b> en face de blanc-vert, blanc-<b>rouge</b> à gauche. Place-les bien entre elles ; un dernier <span class="kbd">D</span>, <span class="kbd">D'</span> ou <span class="kbd">D2</span> aligne tout d'un coup.</li>
          <li><b>Arête en haut, blanc vers le haut</b> (le plus facile) : tourne <span class="kbd">U</span> jusqu'à ce qu'elle soit au-dessus de son centre, puis un demi-tour : <span class="kbd">F2</span>, <span class="kbd">R2</span>, <span class="kbd">L2</span> ou <span class="kbd">B2</span>.</li>
          <li><b>Arête en haut, blanc sur le côté</b> (retournée) : tourne <span class="kbd">U</span> pour que le blanc soit sur la face de sa couleur (ex. blanc-vert : blanc tourné vers toi, au-dessus du centre vert), puis <span class="kbd">U' R' F R</span> (ou <span class="kbd">U L F' L'</span>). Le R' puis R remet en place ce qu'il a bougé. Côté orange (à droite), même geste : <span class="kbd">U' B' R B</span>.</li>
          <li><b>Arête au milieu</b> (couche du milieu) : un seul quart de tour la descend (ex. <span class="kbd">R</span>, <span class="kbd">F'</span>). Si ça déplace une arête déjà placée, tourne d'abord <span class="kbd">D</span> pour la mettre à l'abri, puis remets-la.</li>
          <li><b>Arête en bas mais fausse</b> : sors-la (<span class="kbd">F2</span> ou <span class="kbd">F</span>) et remets-la comme ci-dessus.</li>
          <li><b>Commence par les 2 arêtes les plus faciles</b> : souvent une est déjà en bas ou une autre est en haut, blanc vers le haut.</li>
          <li><b>Exercice</b> : avant de toucher « Voir la solution », cherche ta croix de tête (8 coups max), fais-la, puis compare avec la solution la plus courte. Petit à petit, tu verras les mêmes astuces revenir.</li>
        </ol>
      </details>
      <div id="trCheck" ${TR.show.check ? '' : 'hidden'}>
        <div class="group-title"><h3>Ton cube doit ressembler à ça</h3><span>sinon, un mouvement est faux</span></div>
        <div class="stage"><div class="scene" id="trScrCube"></div><span class="hint">glisse pour le tourner · double-tap = recentrer</span></div>
        <p class="mute" style="font-size:13px;text-align:center;margin:8px 0">Tiens-le comme le tien : jaune en haut, vert devant. Fais glisser pour voir le dessous et l'arrière.</p>
        <div class="netbox">${netSVG(TR.scr)}</div>
        <p class="mute" style="font-size:13px;text-align:center">Patron : la croix du milieu est vue de face (jaune en haut, blanc en bas, vert au centre).</p>
      </div>
      <div class="row" style="justify-content:center;margin-top:14px"><button class="btn primary" data-tr="sol">${TR.show.sol ? 'Cacher la solution' : 'Voir la solution (croix + F2L)'}</button></div>
      <div id="trSol" ${TR.show.sol ? '' : 'hidden'}>
        <div class="tip">Garde le cube <b>comme pour le mélange : blanc en bas, vert devant</b>, et <b>ne le tourne jamais</b>, même pour les F2L : chaque algo est adapté à l'emplacement où va la paire (devant, derrière, à gauche, à droite). La croix se fait en dessous : penche juste un peu le cube pour la regarder.</div>
        <div class="stage" style="margin-top:10px"><div class="scene" id="trCube"></div><span class="hint">glisse · double-tap = recentrer</span>
          <div class="dqscore" id="trPhase"></div>
          <button class="btn small speed" data-tr="speed">${settings.speed}×</button></div>
        <div class="controls">
          <button class="btn icon" data-act="reset" aria-label="Recommencer">${ICON.reset}</button>
          <button class="btn icon" data-act="prev" aria-label="Mouvement précédent">${ICON.prev}</button>
          <button class="btn icon big primary" data-act="play" aria-label="Lecture">${ICON.play}</button>
          <button class="btn icon" data-act="next" aria-label="Mouvement suivant">${ICON.next}</button>
        </div>
        ${R.segs.map((s, j) => `<div class="card seg-sol" data-seg="${j}">
          <div class="row" style="justify-content:space-between"><h3 style="margin:0">${j === 0 ? '✚ ' : (j + '. ')}${s.title}</h3>
            <span class="mute" style="font-size:13px">${nMoves(s.toks)} coup${nMoves(s.toks) > 1 ? 's' : ''}</span></div>
          <div class="alg bigalg">${tokHTML(s)}</div>
          ${j === 0 ? crossInfo(R, crossSteps) : pairInfo(s.step)}
          <button class="btn small" data-jump="${j}">▶ Voir cette étape</button>
        </div>`).join('')}
        ${R.failed ? '<p class="bad">Je n\'ai pas trouvé la suite pour une paire.</p>' : `<div class="tip">Ensuite : OLL puis PLL (onglet Algos). Total croix + F2L : <b>${nMoves(R.all)} coups</b>.</div>`}
      </div>`;
    function crossInfo(R, steps) {
      const alts = R.cross.sols.map((s, k) => `<button class="chip ${k === TR.pick ? 'on' : ''}" data-pick="${k}">${RC.format(s)}</button>`).join('');
      return `<p class="mute" style="font-size:13px;margin:8px 0">C'est la croix la plus courte possible : <b>${R.cross.depth} coups</b> (calculée en essayant toutes les combinaisons, il y a ${R.cross.count >= 3000 ? 'plus de 3000' : R.cross.count} solutions de ${R.cross.depth} coups). Parmi elles, celle-ci évite au maximum B et D, plus durs à faire avec les doigts.</p>
        <ol class="crosssteps">${steps.map((s, k) => `<li><b>${RC.tokStr(s.tok)}</b> ${s.gained.length ? `<span class="good">→ ${s.gained.join(', ')} ${s.gained.length > 1 ? 'placées' : 'placée'}</span>` : s.lost.length ? `<span class="mute">(déplace ${s.lost.join(', ')}, remise plus tard)</span>` : k === steps.length - 1 ? '<span class="good">→ aligne toutes les arêtes avec les centres</span>' : '<span class="mute">prépare</span>'}${k === steps.length - 1 ? ' <span class="good">✓</span>' : ` <span class="mute">· ${s.n}/4</span>`}</li>`).join('')}</ol>
        <p class="mute" style="font-size:12.5px;margin:4px 0">« Placée » = bien placée par rapport aux autres arêtes blanches. Les arêtes peuvent être justes entre elles avant d'être alignées avec les centres : un dernier D ou D' les aligne toutes d'un coup.</p>
        ${R.cross.sols.length > 1 ? `<div class="mute" style="font-size:12.5px;margin:6px 0 4px">Autres croix de ${R.cross.depth} coups :</div><div class="chips" style="flex-wrap:wrap">${alts}</div>` : ''}`;
    }
    function pairInfo(s) {
      const orig = RC.parse(curAlg(s.cs)), alg = s.alg, body = s.toks;
      const tail = body.slice(body.length - alg.length);
      const exact = RC.format(tail) === RC.format(alg);
      const prep = body.slice(0, body.length - alg.length);
      const link = `<a href="#case/${s.cs.id}">${esc(s.cs.name)}</a>`;
      const adapted = s.same ? `l'algo du ${link}` : `l'algo du ${link} (<b>${RC.format(orig)}</b>) adapté à l'emplacement ${s.where}${s.mirror ? ' en miroir' : ''}`;
      const parts = [];
      if (exact) {
        if (prep.length) parts.push(`<b>${RC.format(prep)}</b> : préparation`);
        parts.push(`<b>${RC.format(alg)}</b> : ${adapted}`);
      } else parts.push(`préparation puis ${adapted} (<b>${RC.format(alg)}</b>), collés ensemble : des U s'annulent ou se combinent`);
      return `<p class="mute" style="font-size:13px;margin:8px 0">Emplacement <b>${s.where}</b>. ${parts.join(' · ')}.${s.bonus.length ? ` <span class="good">Bonus : la paire ${s.bonus.join(', ')} est résolue en même temps !</span>` : ''}</p>`;
    }
    let p = null;
    const segAt = i => { let j = 0; R.segs.forEach((s, k) => { if (i >= s.from) j = k; }); return j; };
    const piecesFor = j => {
      const on = new Set(SOLVE.CROSS);
      RC.CUBIES.forEach((c, i) => { if (c.type === 'center') on.add(i); });
      for (let k = 1; k <= j && k < R.segs.length; k++) {
        const st = R.segs[k].step;
        [st.pair, ...st.bonus].forEach(n => { const sl = SOLVE.SLOTS4.find(x => x.name === n); on.add(sl.corner); on.add(sl.edge); });
      }
      return on;
    };
    let curSeg = -1;
    const sync = () => {
      const i = p.index, j = segAt(Math.min(i, R.all.length - 1));
      $$('#trSol [data-gi]').forEach(el => { const g = +el.dataset.gi; el.classList.toggle('done', g < i); el.classList.toggle('cur', !!p.anim && g === i); });
      $$('#trSol [data-seg]').forEach(el => el.classList.toggle('on', +el.dataset.seg === j));
      $('#trPhase').textContent = j === 0 ? 'Croix' : 'Paire ' + j + '/4';
      if (j !== curSeg) {
        curSeg = j;
        const on = piecesFor(j);
        p.opts.mask = i2 => on.has(i2);
        p.rx = j === 0 ? 32 : -26; p.applyView();
        p.setCube(p.cube);
      }
    };
    const jump = j => {
      p.pause(); p.stop();
      p.index = R.segs[j].from; curSeg = -1;
      p.setCube(R.start.clone().apply(R.all.slice(0, p.index)));
      sync();
      setTimeout(() => p.play(), 350);
    };
    if (TR.show.check) makePlayer($('#trScrCube'), { rx: -26, ry: -34 }).setCube(R.start);
    if (TR.show.sol) {
      p = makePlayer($('#trCube'), { rx: 32, ry: -34 });
      p.tokens = R.all; p.caseCube = R.start.clone(); p.reset();
      p.opts.onStep = sync;
      const origAnim = p.animate.bind(p);
      p.animate = (tok, cb) => { origAnim(tok, cb); sync(); };
      const origReset = p.reset.bind(p);
      p.reset = () => { curSeg = -1; origReset(); };
      const playBtn = $('[data-act=play]');
      p.onPlay = on => { playBtn.innerHTML = on ? ICON.pause : ICON.play; };
      sync();
    }
    view.onclick = e => {
      const b = e.target.closest('[data-tr],[data-act],[data-jump],[data-pick]');
      if (!b) return;
      if (b.dataset.pick) { TR.pick = +b.dataset.pick; trainSolve(); killPlayers(); trainCross(box); return; }
      if (b.dataset.jump) { jump(+b.dataset.jump); $('#trCube').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      switch (b.dataset.tr || b.dataset.act) {
        case 'new': TR.scr = RC.scramble(20); TR.pick = 0; trainSolve(); killPlayers(); trainCross(box); break;
        case 'check': TR.show.check = !TR.show.check; store.set('trShow', TR.show); killPlayers(); trainCross(box); break;
        case 'sol': TR.show.sol = !TR.show.sol; store.set('trShow', TR.show); killPlayers(); trainCross(box); if (TR.show.sol) $('#trSol').scrollIntoView({ behavior: 'smooth' }); break;
        case 'speed': {
          const sp = [0.5, 1, 1.5, 2]; settings.speed = sp[(sp.indexOf(settings.speed) + 1) % sp.length];
          store.set('settings', settings); p.opts.speed = settings.speed; b.textContent = settings.speed + '×'; break;
        }
        case 'play': p.playing ? p.pause() : p.play(); break;
        case 'next': p.pause(); p.stepFwd(); break;
        case 'prev': p.pause(); p.stepBack(); break;
        case 'reset': p.reset(); break;
      }
    };
  }

  /* --- Croix en boucle --- */
  const XLEV = { facile: [2, 4, 'Facile', '2 à 4 coups'], moyen: [5, 6, 'Moyen', '5 ou 6 coups'], dur: [7, 8, 'Difficile', '7 ou 8 coups'] };
  const XC = { level: store.get('xcLevel', 'moyen'), cur: null, n: 0, phase: 'scr', t0: 0, ms: null, check: false, sol: false, pick: 0, times: store.get('xcTimes', []), showN: store.get('xcShowN', true) };
  function xcNew() {
    const [lo, hi] = XLEV[XC.level];
    XC.cur = SOLVE.crossScramble(lo, hi);
    XC.n++; XC.phase = 'scr'; XC.ms = null; XC.check = false; XC.sol = false; XC.pick = 0;
  }
  function trainLoop(box) {
    if (!XC.cur) xcNew();
    const cube = new RC.Cube().apply(XC.cur.scr);
    const cross = SOLVE.solveCross(cube, 3);
    if (XC.pick >= cross.sols.length) XC.pick = 0;
    const sol = cross.sols[XC.pick];
    const steps = SOLVE.crossSteps(cube, sol);
    const last = XC.times.slice(0, 5), avg = last.length ? last.reduce((a, t) => a + t.ms, 0) / last.length : null;
    const best = XC.times.length ? Math.min(...XC.times.map(t => t.ms)) : null;
    const showStage = XC.check || XC.sol;
    box.innerHTML = `
      <details class="card prose crosstips hide-run"><summary><b>Comment ça marche</b></summary>
        <ol>
          <li>Pars d'un cube <b>résolu</b> (ou juste avec la croix blanche faite), <b>jaune en haut, vert devant</b>.</li>
          <li>Fais le petit mélange, puis touche le chrono et refais la croix <b>en bas</b>, sans tourner le cube.</li>
          <li>Touche n'importe où pour arrêter : la solution la plus courte s'affiche. Compare avec ce que tu as fait.</li>
          <li>Vérifie que ta croix est bien finie (alignée avec les centres), puis « Mélange suivant » : on enchaîne.</li>
        </ol>
        <p class="mute" style="font-size:13px">Le reste du cube n'a aucune importance, il se mélange au fil des tours. Seules les 4 arêtes blanches comptent.</p>
      </details>
      <div class="seg hide-run" style="margin-top:12px" id="xcLev">${Object.keys(XLEV).map(k => `<button data-lev="${k}" class="${XC.level === k ? 'on' : ''}">${XLEV[k][2]}<br><small class="mute" style="font-weight:600;font-size:11px">${XLEV[k][3]}</small></button>`).join('')}</div>
      <div class="card stack hide-run" style="margin-top:12px">
        <div class="row" style="justify-content:space-between"><span class="eyebrow">Mélange n°${XC.n}</span>
          <label class="toggle" style="font-size:12.5px"><input type="checkbox" id="xcShowN" ${XC.showN ? 'checked' : ''}> objectif</label></div>
        <div class="bigmoves">${RC.parse(XC.cur.scr).map(t => `<span><b>${RC.tokStr(t)}</b></span>`).join('')}</div>
        ${XC.showN ? `<p style="text-align:center;margin:0">Objectif : la croix en <b class="grad" style="font-size:20px">${cross.depth} coup${cross.depth > 1 ? 's' : ''}</b></p>` : ''}
      </div>
      <div class="timer-zone ${XC.phase === 'done' ? '' : ''}" id="xz" style="margin-top:12px;min-height:22vh">
        <div class="time" id="xzTime">${XC.ms != null ? fmt(XC.ms) : '0.00'}</div>
        <div class="mute hide-run" style="margin-top:8px;font-size:13px">${XC.phase === 'done' ? 'Croix faite ! Touche « Mélange suivant » pour continuer' : 'Mélange fait ? Touche ici pour lancer le chrono'}</div>
      </div>
      <div class="row hide-run" style="justify-content:center;flex-wrap:wrap;margin-top:12px">
        ${XC.sol ? '' : `<button class="btn" data-xc="check">${XC.check ? 'Cacher' : 'Vérifier mon mélange'}</button><button class="btn" data-xc="sol">Voir la solution</button>`}
        <button class="btn primary" data-xc="next">Mélange suivant ›</button>
      </div>
      <div class="hide-run" ${showStage ? '' : 'hidden'}>
        <p class="mute" style="text-align:center;font-size:13px;margin:12px 0 6px">${XC.sol ? 'La solution, vue par en dessous (seules les pièces blanches comptent)' : 'Ton cube vu par en dessous : seules les arêtes blanches comptent'}</p>
        <div class="stage"><div class="scene" id="xcCube"></div><span class="hint">glisse · double-tap = recentrer</span></div>
        ${XC.sol ? `<div class="controls">
          <button class="btn icon" data-act="reset" aria-label="Recommencer">${ICON.reset}</button>
          <button class="btn icon" data-act="prev" aria-label="Mouvement précédent">${ICON.prev}</button>
          <button class="btn icon big primary" data-act="play" aria-label="Lecture">${ICON.play}</button>
          <button class="btn icon" data-act="next" aria-label="Mouvement suivant">${ICON.next}</button>
        </div>
        <div class="card">
          <div class="row" style="justify-content:space-between"><h3 style="margin:0">Croix la plus courte</h3><span class="mute" style="font-size:13px">${cross.depth} coups</span></div>
          <div class="alg bigalg" id="xcToks">${sol.map((t, k) => `<span data-gi="${k}">${RC.tokStr(t)}</span>`).join('')}</div>
          <ol class="crosssteps">${steps.map((s, k) => `<li><b>${RC.tokStr(s.tok)}</b> ${s.gained.length ? `<span class="good">→ ${s.gained.join(', ')} ${s.gained.length > 1 ? 'placées' : 'placée'}</span>` : s.lost.length ? `<span class="mute">(déplace ${s.lost.join(', ')}, remise plus tard)</span>` : k === steps.length - 1 ? '<span class="good">→ aligne toutes les arêtes avec les centres</span>' : '<span class="mute">prépare</span>'}${k === steps.length - 1 ? ' <span class="good">✓</span>' : ` <span class="mute">· ${s.n}/4</span>`}</li>`).join('')}</ol>
          ${cross.sols.length > 1 ? `<div class="mute" style="font-size:12.5px;margin:6px 0 4px">Autres croix de ${cross.depth} coups :</div><div class="chips" style="flex-wrap:wrap">${cross.sols.map((s, k) => `<button class="chip ${k === XC.pick ? 'on' : ''}" data-pick="${k}">${RC.format(s)}</button>`).join('')}</div>` : ''}
        </div>` : ''}
      </div>
      <div class="group-title hide-run"><h3>Mes croix</h3>${XC.times.length ? '<button class="btn small" data-xc="clear">Effacer</button>' : ''}</div>
      <div class="stats hide-run">${[['Croix', XC.times.length || '—'], ['Meilleur', best != null ? fmt(best) : '—'], ['Moy. 5', avg != null ? fmt(avg) : '—']].map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('')}</div>
      <div class="times hide-run" style="margin-top:10px">${XC.times.slice(0, 30).map(t => `<button>${fmt(t.ms)}<span class="mute" style="font-size:11px"> ${t.n}c</span></button>`).join('')}</div>`;

    let p = null;
    if (showStage) {
      const on = new Set(SOLVE.CROSS);
      RC.CUBIES.forEach((c, i) => { if (c.type === 'center') on.add(i); });
      p = makePlayer($('#xcCube'), { rx: 32, ry: -34, mask: i => on.has(i), speed: settings.speed });
      p.tokens = sol; p.caseCube = cube; p.reset();
      if (XC.sol) {
        const sync = () => $$('#xcToks [data-gi]').forEach(el => { const g = +el.dataset.gi; el.classList.toggle('done', g < p.index); el.classList.toggle('cur', !!p.anim && g === p.index); });
        p.opts.onStep = sync;
        const origAnim = p.animate.bind(p);
        p.animate = (tok, cb) => { origAnim(tok, cb); sync(); };
        const playBtn = $('[data-act=play]');
        p.onPlay = on2 => { playBtn.innerHTML = on2 ? ICON.pause : ICON.play; };
        setTimeout(() => { if (players.includes(p)) p.play(); }, 600);
      }
    }
    const redraw = () => { killPlayers(); trainLoop(box); };
    const xz = $('#xz');
    xz.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (XC.phase === 'scr') {
        XC.phase = 'run'; XC.t0 = performance.now(); xz.classList.add('run'); document.body.classList.add('running');
        const loop = () => { if (XC.phase !== 'run' || !$('#xzTime')) return; $('#xzTime').textContent = fmt(performance.now() - XC.t0).replace(/(\.\d)\d$/, '$1'); requestAnimationFrame(loop); };
        loop();
      } else if (XC.phase === 'run') {
        XC.ms = Math.round(performance.now() - XC.t0); XC.phase = 'done'; document.body.classList.remove('running');
        XC.times.unshift({ ms: XC.ms, n: cross.depth, d: Date.now() }); XC.times = XC.times.slice(0, 200); store.set('xcTimes', XC.times);
        XC.sol = true; redraw();
      }
    });
    $('#xcShowN').onchange = e => { XC.showN = e.target.checked; store.set('xcShowN', XC.showN); redraw(); };
    view.onclick = e => {
      const b = e.target.closest('[data-xc],[data-lev],[data-pick],[data-act]'); if (!b) return;
      if (b.dataset.lev) { XC.level = b.dataset.lev; store.set('xcLevel', XC.level); xcNew(); redraw(); return; }
      if (b.dataset.pick) { XC.pick = +b.dataset.pick; redraw(); return; }
      if (b.dataset.act) {
        if (!p) return;
        if (b.dataset.act === 'play') p.playing ? p.pause() : p.play();
        if (b.dataset.act === 'next') { p.pause(); p.stepFwd(); }
        if (b.dataset.act === 'prev') { p.pause(); p.stepBack(); }
        if (b.dataset.act === 'reset') p.reset();
        return;
      }
      switch (b.dataset.xc) {
        case 'next': xcNew(); redraw(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
        case 'check': XC.check = !XC.check; redraw(); break;
        case 'sol': XC.sol = true; if (XC.phase === 'scr') XC.phase = 'done'; redraw(); break;
        case 'clear': if (confirm('Effacer toutes les croix ?')) { XC.times = []; store.set('xcTimes', XC.times); redraw(); } break;
      }
    };
  }

  /* ---------- Chrono ---------- */
  const T = { times: store.get('times', []), scr: RC.scramble(20), state: 'idle', start: 0, raf: 0, holdT: 0, inspStart: 0, inspPen: 0 };
  const fmt = ms => { if (ms == null) return '—'; if (ms === Infinity) return 'DNF'; const s = ms / 1000; return s >= 60 ? Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5, '0') : s.toFixed(2); };
  const val = t => t.pen === 'dnf' ? Infinity : t.ms + (t.pen === '+2' ? 2000 : 0);
  function avg(n) {
    if (T.times.length < n) return null;
    const v = T.times.slice(0, n).map(val).sort((a, b) => a - b);
    const cut = Math.max(1, Math.ceil(n * 0.05));
    const mid = v.slice(cut, n - cut);
    if (mid.includes(Infinity)) return Infinity;
    return mid.reduce((a, b) => a + b, 0) / mid.length;
  }
  function netSVG(scr) {
    const c = new RC.Cube().apply(scr), S = 10, pos = { U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6] };
    let s = '<svg class="net" viewBox="-1 -1 122 92">';
    for (const f in pos) {
      const g = c.faceGrid(f), [ox, oy] = pos[f];
      g.forEach((col, i) => { s += `<rect x="${(ox + i % 3) * S + 0.6}" y="${(oy + ((i / 3) | 0)) * S + 0.6}" width="${S - 1.2}" height="${S - 1.2}" rx="1.6" fill="${RC.COLORS[col]}"/>`; });
    }
    return s + '</svg>';
  }
  PAGES.timer = function () {
    T.player = null;
    view.innerHTML = `
      <div class="head hide-run"><div><div class="eyebrow">Entraînement</div><h1>Chrono</h1></div>
        <label class="toggle"><input type="checkbox" id="insp" ${settings.insp ? 'checked' : ''}> Inspection 15 s</label></div>
      <div class="card hide-run" style="margin-bottom:12px">
        <div class="scramble" id="scr"></div>
        <div class="row" style="justify-content:center;gap:8px;margin-top:10px">
          <button class="btn small" data-t="new">Nouveau mélange</button><button class="btn small" data-t="net">Voir le cube</button></div>
        <div id="netBox" hidden style="margin-top:12px">
          <div class="stage"><div class="scene" id="timCube"></div><span class="hint">glisse pour le tourner</span></div>
          <div id="timNet" style="margin-top:10px"></div></div>
      </div>
      <div class="timer-zone" id="tz"><div class="time" id="time">0.00</div><div class="mute hide-run" id="tzHint" style="margin-top:10px;font-size:13px">Maintiens appuyé, relâche pour lancer · Espace sur ordinateur</div></div>
      <div class="stats hide-run" style="margin-top:12px" id="stats"></div>
      <div class="group-title hide-run"><h3>Historique</h3><button class="btn small" data-t="clear">Effacer</button></div>
      <div class="times hide-run" id="times"></div>`;
    drawTimer();
    const tz = $('#tz');
    tz.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
    tz.addEventListener('pointerup', e => { e.preventDefault(); release(); });
    tz.addEventListener('pointercancel', () => release(true));
    view.onclick = e => {
      const b = e.target.closest('[data-t],[data-ti]'); if (!b) return;
      if (b.dataset.t === 'new') { T.scr = RC.scramble(20); drawTimer(); }
      if (b.dataset.t === 'net') {
        const n = $('#netBox'); n.hidden = !n.hidden;
        b.textContent = n.hidden ? 'Voir le cube' : 'Cacher le cube';
        if (!n.hidden && !T.player) { T.player = makePlayer($('#timCube'), { rx: -26, ry: -34 }); drawTimer(); }
      }
      if (b.dataset.t === 'clear' && confirm('Effacer tous les temps ?')) { T.times = []; store.set('times', T.times); drawTimer(); }
      if (b.dataset.ti != null) timeSheet(+b.dataset.ti);
    };
    $('#insp').onchange = e => { settings.insp = e.target.checked; store.set('settings', settings); };
  };
  function drawTimer() {
    if (!$('#scr')) return;
    $('#scr').textContent = T.scr;
    $('#timNet').innerHTML = netSVG(T.scr);
    if (T.player && players.includes(T.player)) T.player.setCube(new RC.Cube().apply(T.scr));
    const best = T.times.length ? Math.min(...T.times.map(val)) : null;
    const mean = T.times.length ? T.times.map(val).filter(v => v !== Infinity) : [];
    $('#stats').innerHTML = [['Meilleur', best], ['ao5', avg(5)], ['ao12', avg(12)], ['Moyenne', mean.length ? mean.reduce((a, b) => a + b, 0) / mean.length : null]]
      .map(([n, v]) => `<div><small>${n}</small><b>${fmt(v)}</b></div>`).join('');
    $('#times').innerHTML = T.times.slice(0, 60).map((t, i) => `<button data-ti="${i}">${fmt(val(t))}${t.pen === '+2' ? '<span class="mute">+</span>' : ''}</button>`).join('') || '<p class="mute">Aucun temps pour l\'instant.</p>';
  }
  function setTZ(cls, txt) { const tz = $('#tz'); if (!tz) return; tz.className = 'timer-zone ' + (cls || ''); if (txt != null) $('#time').textContent = txt; }
  function press() {
    if (T.state === 'run') { stopTimer(); return; }
    if (T.state === 'idle' && settings.insp) { T.state = 'insp'; T.inspStart = performance.now(); document.body.classList.add('running'); inspLoop(); return; }
    if (T.state === 'idle' || T.state === 'insp') {
      T.holdFrom = T.state; T.state = 'hold'; setTZ('hold');
      T.holdT = setTimeout(() => { if (T.state === 'hold') { T.state = 'ready'; setTZ('ready', '0.00'); } }, 350);
    }
  }
  function release(cancel) {
    clearTimeout(T.holdT);
    if (T.state === 'hold') { T.state = T.holdFrom === 'insp' ? 'insp' : 'idle'; setTZ(T.state === 'insp' ? 'insp' : ''); return; }
    if (T.state === 'ready' && !cancel) {
      T.state = 'run'; T.start = performance.now(); setTZ('run'); document.body.classList.add('running');
      T.inspPen = settings.insp ? (T.start - T.inspStart > 17000 ? 'dnf' : T.start - T.inspStart > 15000 ? '+2' : '') : '';
      const loop = () => { if (T.state !== 'run') return; $('#time').textContent = fmt(performance.now() - T.start).replace(/(\.\d)\d$/, '$1'); T.raf = requestAnimationFrame(loop); };
      loop();
    }
  }
  function inspLoop() {
    if (T.state !== 'insp' && T.state !== 'hold' && T.state !== 'ready') return;
    const left = 15 - (performance.now() - T.inspStart) / 1000;
    if (T.state === 'insp') setTZ('insp', left > 0 ? Math.ceil(left) : left > -2 ? '+2' : 'DNF');
    requestAnimationFrame(inspLoop);
  }
  function stopTimer() {
    cancelAnimationFrame(T.raf);
    const ms = Math.round(performance.now() - T.start);
    T.state = 'idle'; document.body.classList.remove('running');
    T.times.unshift({ ms, pen: T.inspPen || '', scr: T.scr, d: Date.now() });
    store.set('times', T.times);
    T.scr = RC.scramble(20);
    setTZ('', fmt(val(T.times[0])));
    drawTimer();
  }
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || !$('#tz') || e.repeat) return;
    e.preventDefault(); press();
  });
  document.addEventListener('keyup', e => { if (e.code === 'Space' && $('#tz')) { e.preventDefault(); release(); } });
  function timeSheet(i) {
    const t = T.times[i];
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet stack"><div class="row" style="justify-content:space-between"><h2>${fmt(val(t))}</h2><span class="mute">${new Date(t.d).toLocaleString('fr-FR')}</span></div>
      <div class="algtext mute">${esc(t.scr)}</div>
      <div class="seg"><button data-p="" class="${!t.pen ? 'on' : ''}">OK</button><button data-p="+2" class="${t.pen === '+2' ? 'on' : ''}">+2</button><button data-p="dnf" class="${t.pen === 'dnf' ? 'on' : ''}">DNF</button></div>
      <div class="row"><button class="btn" style="flex:1;color:var(--bad)" data-del>Supprimer</button><button class="btn primary" style="flex:1" data-ok>Fermer</button></div></div>`;
    document.body.appendChild(bg);
    bg.onclick = e => {
      if (e.target === bg || e.target.closest('[data-ok]')) bg.remove();
      const p = e.target.closest('[data-p]'); if (p) { t.pen = p.dataset.p; store.set('times', T.times); drawTimer(); bg.remove(); }
      if (e.target.closest('[data-del]')) { T.times.splice(i, 1); store.set('times', T.times); drawTimer(); bg.remove(); }
    };
  }

  /* ---------- Démarrage ---------- */
  route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
