/* Rendu : schémas SVG (vue de dessus OLL/PLL, vue iso F2L) + cube 3D animé en CSS */
(function () {
  'use strict';
  const { Cube, CUBIES, COLORS, NORMAL, parse, invertToks, mulVec, rotMat, mulMat, MOVES, format } = RC;
  const GREY = '#2c3140';
  const DIM = '#3a4052';

  /* ---------- AUF automatique pour des flèches PLL propres ---------- */
  function movedLL(c) {
    let n = 0;
    for (let i = 0; i < 26; i++) {
      const cb = CUBIES[i];
      if (cb.h[1] !== 1 || cb.type === 'center') continue;
      if (c.pos(i).join() !== cb.h.join()) n++;
    }
    return n;
  }
  const aufCache = {};
  function withAUF(alg, set) {
    if (set !== 'pll') return alg;
    if (aufCache[alg] !== undefined) return aufCache[alg];
    let best = alg, bestN = 99;
    ['', " U", " U2", " U'"].forEach(s => {
      const a = alg + s;
      const n = movedLL(new Cube().apply(invertToks(parse(a))).normalize());
      if (n < bestN) { bestN = n; best = a; }
    });
    return (aufCache[alg] = best);
  }
  function caseCube(alg) { return new Cube().apply(invertToks(parse(alg))).normalize(); }

  /* ---------- Vue de dessus (dernière couche) ---------- */
  function llSVG(alg, set, opts) {
    opts = opts || {};
    const c = opts.cube || caseCube(alg);
    const sm = c.stickerMap();
    const oll = set === 'oll';
    const col = k => {
      const s = sm[k]; if (!s) return GREY;
      if (opts.edgesOnly) { const q = k.split('|')[0].split(','); if (q[0] !== '0' && q[2] !== '0') return DIM; }
      if (oll) return s.color === 'U' ? COLORS.U : DIM;
      return COLORS[s.color];
    };
    const C = 30, O = 13; // taille case, décalage
    let svg = `<svg viewBox="0 0 116 116" class="diag" aria-hidden="true">`;
    svg += `<rect x="11" y="11" width="94" height="94" rx="8" fill="#0b0d12"/>`;
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
      svg += `<rect x="${O + (x + 1) * C + 1.5}" y="${O + (z + 1) * C + 1.5}" width="${C - 3}" height="${C - 3}" rx="5" fill="${col(`${x},1,${z}|U`)}"/>`;
    }
    for (let i = -1; i <= 1; i++) {
      const a = O + (i + 1) * C + 3, w = C - 6;
      svg += `<rect x="${a}" y="1" width="${w}" height="9" rx="3" fill="${col(`${i},1,-1|B`)}"/>`;
      svg += `<rect x="${a}" y="106" width="${w}" height="9" rx="3" fill="${col(`${i},1,1|F`)}"/>`;
      svg += `<rect x="1" y="${a}" width="9" height="${w}" rx="3" fill="${col(`-1,1,${i}|L`)}"/>`;
      svg += `<rect x="106" y="${a}" width="9" height="${w}" rx="3" fill="${col(`1,1,${i}|R`)}"/>`;
    }
    if (set === 'pll' && opts.arrows !== false) svg += arrows(c, C, O);
    return svg + '</svg>';
  }
  function arrows(c, C, O) {
    const cen = p => [O + (p[0] + 1) * C + C / 2, O + (p[2] + 1) * C + C / 2];
    const moves = [];
    for (let i = 0; i < 26; i++) {
      const cb = CUBIES[i];
      if (cb.h[1] !== 1 || cb.type === 'center') continue;
      const p = c.pos(i);
      if (p.join() !== cb.h.join()) moves.push([p.join(), cb.h.join()]);
    }
    const done = {};
    let s = '';
    for (const [from, to] of moves) {
      if (done[from + '>' + to]) continue;
      const back = moves.some(m => m[0] === to && m[1] === from);
      done[from + '>' + to] = done[to + '>' + from] = back;
      let [x1, y1] = cen(from.split(',').map(Number)), [x2, y2] = cen(to.split(',').map(Number));
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), k = 7 / L;
      x1 += dx * k; y1 += dy * k; x2 -= dx * k; y2 -= dy * k;
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="arrow" marker-end="url(#ah)" ${back ? 'marker-start="url(#ahs)"' : ''}/>`;
    }
    return `<defs><marker id="ah" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#111"/></marker>
      <marker id="ahs" viewBox="0 0 10 10" refX="3" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path d="M10,0 L0,5 L10,10 z" fill="#111"/></marker></defs>` + s;
  }

  /* ---------- Vue isométrique (F2L, notation) ---------- */
  // mask(i, color) -> true si l'autocollant doit être coloré
  function isoSVG(cube, mask) {
    const proj = p => [(p[0] - p[2]) * 0.866 * 20 + 70, ((p[0] + p[2]) * 0.5 - p[1]) * 20 + 66];
    const sm = cube.stickerMap();
    let polys = '';
    const faces = { U: [0, 1, 0], F: [0, 0, 1], R: [1, 0, 0] };
    // fond
    for (const f in faces) {
      const n = faces[f], [u, v] = tangents(n);
      const ctr = n.map(x => x * 1.5);
      polys += poly([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => proj(add(ctr, add(scale(u, a * 1.52), scale(v, b * 1.52))))), '#0b0d12');
    }
    for (const f in faces) {
      const n = faces[f], [u, v] = tangents(n);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const p = add(scale(n, 1), add(scale(u, a), scale(v, b)));
        const key = p.map(Math.round).join(',') + '|' + f;
        const st = sm[key];
        const ctr = add(p, scale(n, 0.5));
        const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => proj(add(ctr, add(scale(u, x * 0.43), scale(v, y * 0.43)))));
        const color = st && (!mask || mask(st.cubie, st.color)) ? COLORS[st.color] : DIM;
        polys += poly(pts, color);
      }
    }
    return `<svg viewBox="0 0 140 140" class="diag" aria-hidden="true">${polys}</svg>`;
  }
  function tangents(n) {
    if (n[1]) return [[1, 0, 0], [0, 0, 1]];
    if (n[2]) return [[1, 0, 0], [0, 1, 0]];
    return [[0, 0, 1], [0, 1, 0]];
  }
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const poly = (pts, fill) => `<polygon points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}" stroke="#0b0d12" stroke-width="0.8" stroke-linejoin="round"/>`;

  const F2L_CORNER = CUBIES.findIndex(c => c.h.join() === '1,-1,1');
  const F2L_EDGE = CUBIES.findIndex(c => c.h.join() === '1,0,1');
  const f2lMask = (i) => CUBIES[i].h[1] !== 1 || i === F2L_CORNER || i === F2L_EDGE;
  function f2lSVG(alg) { return isoSVG(caseCube(alg), f2lMask); }

  function diagram(cs, alg) {
    alg = alg || cs.algs[0];
    if (cs.set === 'f2l') return f2lSVG(alg);
    return llSVG(withAUF(alg, cs.set), cs.set);
  }
  const ollMask = (i, color) => CUBIES[i].h[1] !== 1 || color === 'U';
  const maskFor = set => set === 'f2l' ? f2lMask : set === 'oll' ? ollMask : null;

  /* ---------- Cube 3D animé ---------- */
  const SIZE = 56; // px par cubie (mis à l'échelle via CSS --s)
  const FACE_TF = {
    F: 'translateZ(var(--h))', B: 'rotateY(180deg) translateZ(var(--h))',
    R: 'rotateY(90deg) translateZ(var(--h))', L: 'rotateY(-90deg) translateZ(var(--h))',
    U: 'rotateX(90deg) translateZ(var(--h))', D: 'rotateX(-90deg) translateZ(var(--h))'
  };
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  class Player {
    constructor(host, opts) {
      this.opts = Object.assign({ speed: 1, mask: null, rx: -28, ry: -36, onStep: null, onEnd: null }, opts);
      this.host = host;
      host.classList.add('scene');
      host.innerHTML = '';
      this.root = document.createElement('div');
      this.root.className = 'cube3d';
      host.appendChild(this.root);
      this.cubies = CUBIES.map((cb) => {
        const el = document.createElement('div');
        el.className = 'cubie';
        for (const f of ['U', 'D', 'F', 'B', 'R', 'L']) {
          const fe = document.createElement('div');
          fe.className = 'face';
          fe.style.transform = FACE_TF[f];
          if (cb.faces.includes(f)) { const st = document.createElement('i'); fe.appendChild(st); fe._st = st; fe._c = f; }
          el.appendChild(fe);
          el['f' + f] = fe;
        }
        this.root.appendChild(el);
        return el;
      });
      this.rx = this.opts.rx; this.ry = this.opts.ry;
      this.queue = []; this.anim = null; this.tokens = []; this.index = 0; this.playing = false;
      this.setCube(new Cube());
      this.applyView();
      this.bindDrag();
      this._raf = this._raf.bind(this);
    }
    applyView() { this.root.style.transform = `rotateX(${this.rx}deg) rotateY(${this.ry}deg)`; }
    bindDrag() {
      let sx, sy, rx, ry, id = null;
      this.host.addEventListener('pointerdown', e => { id = e.pointerId; sx = e.clientX; sy = e.clientY; rx = this.rx; ry = this.ry; this.host.setPointerCapture(id); });
      this.host.addEventListener('pointermove', e => {
        if (e.pointerId !== id) return;
        this.ry = ry + (e.clientX - sx) * 0.5;
        this.rx = Math.max(-80, Math.min(80, rx - (e.clientY - sy) * 0.5));
        this.applyView();
      });
      const up = () => { id = null; };
      this.host.addEventListener('pointerup', up); this.host.addEventListener('pointercancel', up);
      this.host.addEventListener('dblclick', () => { this.rx = this.opts.rx; this.ry = this.opts.ry; this.applyView(); });
    }
    setCube(cube) {
      this.cube = cube.clone();
      const mask = this.opts.mask;
      CUBIES.forEach((cb, i) => {
        for (const f of cb.faces) {
          const fe = this.cubies[i]['f' + f];
          fe._st.style.background = !mask || mask(i, f) ? COLORS[f] : DIM;
        }
      });
      this.render();
    }
    // matrice CSS : S*M*S avec S = diag(1,-1,1) ; translation = S*M*h*SIZE
    cssMatrix(m, h) {
      const p = mulVec(m, h);
      const a = [m[0], -m[1], m[2], -m[3], m[4], -m[5], m[6], -m[7], m[8]];
      const t = [p[0] * SIZE, -p[1] * SIZE, p[2] * SIZE];
      return `matrix3d(${a[0]},${a[3]},${a[6]},0,${a[1]},${a[4]},${a[7]},0,${a[2]},${a[5]},${a[8]},0,${t[0]},${t[1]},${t[2]},1)`;
    }
    render(partial) {
      for (let i = 0; i < 26; i++) {
        let m = this.cube.m[i];
        if (partial && partial.set[i]) m = mulMat(partial.R, m);
        this.cubies[i].style.transform = this.cssMatrix(m, CUBIES[i].h);
      }
    }
    // ---- séquence ----
    load(alg, set) {
      this.stop();
      this.tokens = parse(alg);
      this.caseCube = new Cube().apply(invertToks(this.tokens));
      this.index = 0;
      this.setCube(this.caseCube);
      this._step();
    }
    _step() { this.opts.onStep && this.opts.onStep(this.index, this.tokens.length); }
    animate(tok, cb) {
      const def = MOVES[tok.base];
      const [axis, sign, layers] = def;
      const set = {};
      for (let i = 0; i < 26; i++) if (layers.includes(this.cube.pos(i)[axis])) set[i] = 1;
      const q = tok.q === 3 ? -1 : tok.q;
      const total = sign * q * Math.PI / 2;
      const dur = (tok.q === 2 ? 420 : 300) / this.opts.speed;
      const t0 = performance.now();
      this.anim = { tok, set, axis, total, t0, dur, cb };
      requestAnimationFrame(this._raf);
    }
    _raf(now) {
      const a = this.anim; if (!a) return;
      const t = Math.min(1, (now - a.t0) / a.dur);
      const R = rotMat(a.axis, a.total * ease(t));
      this.render({ set: a.set, R });
      if (t < 1) { requestAnimationFrame(this._raf); return; }
      this.cube.turn(a.tok);
      this.anim = null;
      this.render();
      a.cb && a.cb();
    }
    busy() { return !!this.anim; }
    stepFwd(cb) {
      if (this.anim || this.index >= this.tokens.length) return false;
      const tok = this.tokens[this.index];
      this.animate(tok, () => { this.index++; this._step(); cb && cb(); });
      return true;
    }
    stepBack(cb) {
      if (this.anim || this.index <= 0) return false;
      const tok = this.tokens[this.index - 1];
      this.animate({ base: tok.base, q: (4 - tok.q) % 4 }, () => { this.index--; this._step(); cb && cb(); });
      return true;
    }
    play() {
      if (this.index >= this.tokens.length) this.reset();
      this.playing = true; this.onPlay && this.onPlay(true);
      const next = () => {
        if (!this.playing) return;
        if (!this.stepFwd(() => setTimeout(next, 60 / this.opts.speed))) {
          this.playing = false; this.onPlay && this.onPlay(false); this.opts.onEnd && this.opts.onEnd();
        }
      };
      next();
    }
    pause() { this.playing = false; this.onPlay && this.onPlay(false); }
    stop() { this.playing = false; this.anim = null; }
    reset() { this.stop(); this.index = 0; this.setCube(this.caseCube || new Cube()); this._step(); this.onPlay && this.onPlay(false); }
    // joue un seul mouvement en boucle (démo notation)
    demo(move) {
      this.stop();
      this.tokens = parse(move); this.caseCube = new Cube(); this.index = 0;
      this.setCube(this.caseCube);
      const loop = () => {
        if (this._demoMove !== move) return;
        this.index = 0;
        this.stepFwd(() => setTimeout(() => {
          if (this._demoMove !== move) return;
          this.stepBack(() => setTimeout(loop, 500));
        }, 650));
      };
      this._demoMove = move;
      setTimeout(loop, 300);
    }
    stopDemo() { this._demoMove = null; this.stop(); }
  }

  window.R3 = { llSVG, isoSVG, f2lSVG, diagram, withAUF, caseCube, Player, maskFor, f2lMask, ollMask, GREY, DIM };
})();
