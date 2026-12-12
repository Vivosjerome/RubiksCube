/* Moteur du Rubik's Cube : modèle par cubies (matrices de rotation entières).
   Repère : x = droite (R), y = haut (U), z = avant (F). Couleurs : U jaune, D blanc, F vert, B bleu, R orange, L rouge (schéma standard : blanc en haut + vert devant = rouge à droite). */
(function (root) {
  'use strict';

  const FACES = ['U', 'D', 'F', 'B', 'R', 'L'];
  const NORMAL = { U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1], R: [1, 0, 0], L: [-1, 0, 0] };
  const COLORS = { U: '#ffd500', D: '#ffffff', F: '#00a651', B: '#0d5bd7', R: '#ff6a00', L: '#d4122b' };
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  function faceOf(n) {
    if (n[0] === 1) return 'R'; if (n[0] === -1) return 'L';
    if (n[1] === 1) return 'U'; if (n[1] === -1) return 'D';
    if (n[2] === 1) return 'F'; return 'B';
  }
  function mulMat(a, b) {
    const r = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
    return r;
  }
  function mulVec(m, v) {
    return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  }
  // Rotation autour d'un axe (0=x,1=y,2=z), angle en radians (convention main droite)
  function rotMat(axis, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    if (axis === 0) return [1, 0, 0, 0, c, -s, 0, s, c];
    if (axis === 1) return [c, 0, s, 0, 1, 0, -s, 0, c];
    return [c, -s, 0, s, c, 0, 0, 0, 1];
  }
  function rotQ(axis, q) { // q quarts de tour (entier, peut être négatif) -> matrice entière
    q = ((q % 4) + 4) % 4;
    const m = rotMat(axis, q * Math.PI / 2);
    return m.map(Math.round);
  }
  const ROTQ = [0, 1, 2].map(a => [0, 1, 2, 3].map(q => rotQ(a, q)));

  // Définition des mouvements : axe, sens du quart "horaire", couches concernées
  const ALL = [-1, 0, 1];
  const MOVES = {
    R: [0, -1, [1]], L: [0, 1, [-1]], M: [0, 1, [0]], r: [0, -1, [0, 1]], l: [0, 1, [-1, 0]], x: [0, -1, ALL],
    U: [1, -1, [1]], D: [1, 1, [-1]], E: [1, 1, [0]], u: [1, -1, [0, 1]], d: [1, 1, [-1, 0]], y: [1, -1, ALL],
    F: [2, -1, [1]], B: [2, 1, [-1]], S: [2, -1, [0]], f: [2, -1, [0, 1]], b: [2, 1, [-1, 0]], z: [2, -1, ALL]
  };

  // Cubies (26)
  const CUBIES = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    const h = [x, y, z];
    const faces = [];
    if (x) faces.push(x > 0 ? 'R' : 'L');
    if (y) faces.push(y > 0 ? 'U' : 'D');
    if (z) faces.push(z > 0 ? 'F' : 'B');
    const type = faces.length === 3 ? 'corner' : faces.length === 2 ? 'edge' : 'center';
    CUBIES.push({ id: CUBIES.length, h, faces, type });
  }

  // ---------- Notation ----------
  const TOKEN_RE = /([RLUDFB]w|[RLUDFBMESxyzrludfb])(\d*)(['’`]?)(\d*)/g;
  function parse(str) {
    const out = [];
    if (!str) return out;
    const s = String(str).replace(/[()[\]{}.,]/g, ' ');
    let m;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(s))) {
      let base = m[1];
      if (base.length === 2) base = base[0].toLowerCase();
      let n = parseInt(m[2] || m[4] || '1', 10);
      if (m[3]) n = -n;
      const q = ((n % 4) + 4) % 4;
      if (q) out.push({ base, q });
    }
    return out;
  }
  function tokStr(t) { return t.base + (t.q === 2 ? '2' : t.q === 3 ? "'" : ''); }
  function format(toks) { return toks.map(tokStr).join(' '); }
  function invertToks(toks) { return toks.slice().reverse().map(t => ({ base: t.base, q: (4 - t.q) % 4 || 2 })); }
  function invert(str) { return format(invertToks(parse(str))); }
  function simplify(toks) {
    const out = [];
    for (const t of toks) {
      const last = out[out.length - 1];
      if (last && last.base === t.base) {
        const q = (last.q + t.q) % 4;
        if (q) last.q = q; else out.pop();
      } else out.push({ base: t.base, q: t.q });
    }
    return out;
  }

  // ---------- Cube ----------
  class Cube {
    constructor() { this.m = CUBIES.map(() => I.slice()); }
    clone() { const c = new Cube(); c.m = this.m.map(a => a.slice()); return c; }
    pos(i) { return mulVec(this.m[i], CUBIES[i].h); }
    turn(tok) {
      const def = MOVES[tok.base];
      if (!def) return this;
      const [axis, sign, layers] = def;
      const R = ROTQ[axis][(((sign * tok.q) % 4) + 4) % 4];
      for (let i = 0; i < 26; i++) {
        const p = mulVec(this.m[i], CUBIES[i].h)[axis];
        if (layers.indexOf(p) >= 0) this.m[i] = mulMat(R, this.m[i]);
      }
      return this;
    }
    apply(alg) { const toks = typeof alg === 'string' ? parse(alg) : alg; for (const t of toks) this.turn(t); return this; }
    isSolved() {
      // résolu à une rotation près : tous les cubies ont la même matrice
      const ref = this.m.find((x, i) => CUBIES[i].type !== 'center').join();
      return this.m.every((x, i) => CUBIES[i].type === 'center' ? mulVec(x, CUBIES[i].h).join() === mulVec(ref.split(',').map(Number), CUBIES[i].h).join() : x.join() === ref);
    }
    // ramène les centres à leur place (annule les rotations du cube entier)
    normalize() {
      const ci = CUBIES.findIndex(c => c.type === 'center' && c.faces[0] === 'U');
      const fi = CUBIES.findIndex(c => c.type === 'center' && c.faces[0] === 'F');
      const pu = this.pos(ci), pf = this.pos(fi);
      for (const R of ROTATIONS) {
        if (mulVec(R, pu).join() === '0,1,0' && mulVec(R, pf).join() === '0,0,1') {
          this.m = this.m.map(x => mulMat(R, x));
          return this;
        }
      }
      return this;
    }
    // map "x,y,z|face" -> couleur (lettre de face d'origine)
    stickerMap() {
      const map = {};
      for (let i = 0; i < 26; i++) {
        const c = CUBIES[i], m = this.m[i], p = mulVec(m, c.h);
        for (const f of c.faces) {
          const n = mulVec(m, NORMAL[f]);
          map[p.join(',') + '|' + faceOf(n)] = { color: f, cubie: i };
        }
      }
      return map;
    }
    // 9 couleurs d'une face, lues comme vue de face (U: arrière en haut, D: avant en haut)
    faceGrid(face) {
      const sm = this.stickerMap();
      const out = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const a = c - 1, b = r - 1; let p;
        switch (face) {
          case 'U': p = [a, 1, b]; break;
          case 'D': p = [a, -1, -b]; break;
          case 'F': p = [a, -b, 1]; break;
          case 'B': p = [-a, -b, -1]; break;
          case 'R': p = [1, -b, -a]; break;
          case 'L': p = [-1, -b, a]; break;
        }
        out.push(sm[p.join(',') + '|' + face].color);
      }
      return out;
    }
  }

  // 24 rotations du cube
  const ROTATIONS = (function () {
    const seen = {}, list = [I.slice()];
    seen[I.join()] = 1;
    for (let k = 0; k < list.length; k++) {
      for (const g of [ROTQ[0][1], ROTQ[1][1], ROTQ[2][1]]) {
        const n = mulMat(g, list[k]);
        if (!seen[n.join()]) { seen[n.join()] = 1; list.push(n); }
      }
    }
    return list;
  })();
  const ROT_INDEX = {};
  ROTATIONS.forEach((r, i) => { ROT_INDEX[r.join()] = i; });

  // Algo + rotation finale qui ramène le cube dans son orientation de départ.
  // Indispensable pour calculer le cas d'un algo qui finit tourné (ex. « x L2 D2 … » sans x' à la fin).
  const ROT_FIX = [];
  ['', 'z', "z'", 'z2', 'x', "x'"].forEach(a => ['', 'y', "y'", 'y2'].forEach(b => ROT_FIX.push(parse((a + ' ' + b).trim()))));
  function closeRot(alg) {
    const toks = typeof alg === 'string' ? parse(alg) : alg;
    const c = new Cube().apply(toks);
    const ui = CUBIES.findIndex(x => x.type === 'center' && x.faces[0] === 'U');
    const fi = CUBIES.findIndex(x => x.type === 'center' && x.faces[0] === 'F');
    for (const fix of ROT_FIX) {
      const d = c.clone().apply(fix);
      if (d.pos(ui).join() === '0,1,0' && d.pos(fi).join() === '0,0,1') return toks.concat(fix);
    }
    return toks;
  }
  // État de départ du cas résolu par l'algo (orientation standard)
  function preState(alg) { return new Cube().apply(invertToks(closeRot(alg))); }

  // ---------- Mélanges ----------
  function scramble(len) {
    len = len || 20;
    const faces = ['R', 'L', 'U', 'D', 'F', 'B'], axisOf = { R: 0, L: 0, U: 1, D: 1, F: 2, B: 2 };
    const out = [];
    while (out.length < len) {
      const f = faces[(Math.random() * 6) | 0];
      const n = out.length;
      if (n && out[n - 1].base === f) continue;
      if (n > 1 && axisOf[out[n - 1].base] === axisOf[f] && out[n - 2].base === f) continue;
      out.push({ base: f, q: 1 + ((Math.random() * 3) | 0) });
    }
    return format(out);
  }

  const API = { closeRot, preState, Cube, CUBIES, FACES, NORMAL, COLORS, MOVES, ROTATIONS, ROT_INDEX, parse, format, tokStr, invert, invertToks, simplify, mulMat, mulVec, rotMat, faceOf, scramble, I };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.RC = API;
})(typeof window !== 'undefined' ? window : this);
