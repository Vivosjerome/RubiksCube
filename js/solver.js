/* Solveurs pour l'entraînement : croix blanche optimale (recherche exhaustive) et F2L paire par paire
   (avec les algos F2L de l'app). Tout est calculé sur le téléphone. */
(function (root) {
  'use strict';
  const RC = root.RC || require('./cube.js');
  const { Cube, CUBIES, NORMAL, MOVES, ROTATIONS, ROT_INDEX, parse, format, mulVec, mulMat, faceOf } = RC;

  const rotQ = (axis, q) => RC.rotMat(axis, q * Math.PI / 2).map(Math.round);
  const FACE_NAME = { U: 'jaune', D: 'blanc', F: 'vert', B: 'bleu', R: 'orange', L: 'rouge' };
  const T = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const ID = RC.I.join();

  const UC = CUBIES.findIndex(c => c.type === 'center' && c.faces[0] === 'U');
  const FC = CUBIES.findIndex(c => c.type === 'center' && c.faces[0] === 'F');
  // orientation du cube entier : rotation qui envoie la position de départ des centres sur leur position actuelle
  function frameOf(c) {
    const pu = c.pos(UC).join(), pf = c.pos(FC).join();
    return ROTATIONS.find(R => mulVec(R, [0, 1, 0]).join() === pu && mulVec(R, [0, 0, 1]).join() === pf);
  }
  const solvedIn = (c, i, F) => c.m[i].join() === F.join();

  /* ================= Croix ================= */
  const CROSS = CUBIES.map((c, i) => i).filter(i => CUBIES[i].type === 'edge' && CUBIES[i].h[1] === -1);
  // 24 emplacements d'arête = position + face où se trouve l'autocollant blanc
  const SLOTS = [], SLOT_IX = {};
  CUBIES.forEach(c => {
    if (c.type !== 'edge') return;
    c.faces.forEach(f => { SLOT_IX[c.h.join() + '|' + f] = SLOTS.length; SLOTS.push([c.h, NORMAL[f]]); });
  });
  const FACE_MOVES = [];
  ['U', 'D', 'F', 'B', 'R', 'L'].forEach(f => [1, 2, 3].forEach(q => FACE_MOVES.push({ base: f, q })));
  const TRANS = FACE_MOVES.map(t => {
    const [axis, sign, layers] = MOVES[t.base];
    const R = rotQ(axis, sign * t.q);
    return SLOTS.map(([p, n]) => {
      if (!layers.includes(p[axis])) return SLOT_IX[p.join() + '|' + faceOf(n)];
      return SLOT_IX[mulVec(R, p).join() + '|' + faceOf(mulVec(R, n))];
    });
  });
  const crossSlots = c => CROSS.map(i => SLOT_IX[c.pos(i).join() + '|' + faceOf(mulVec(c.m[i], NORMAL.D))]);
  const enc = s => ((s[0] * 24 + s[1]) * 24 + s[2]) * 24 + s[3];
  let DIST = null;
  function crossTable() {
    if (DIST) return DIST;
    DIST = new Int8Array(24 ** 4).fill(-1);
    const start = crossSlots(new Cube());
    let front = [start]; DIST[enc(start)] = 0;
    for (let d = 0; front.length; d++) {
      const next = [];
      for (const s of front) for (const tr of TRANS) {
        const n = [tr[s[0]], tr[s[1]], tr[s[2]], tr[s[3]]], k = enc(n);
        if (DIST[k] < 0) { DIST[k] = d + 1; next.push(n); }
      }
      front = next;
    }
    return DIST;
  }
  const crossDepth = cube => crossTable()[enc(crossSlots(cube))];
  // petit mélange (à faire sur un cube dont la croix est faite) dont la croix optimale fait entre lo et hi coups
  function crossScramble(lo, hi) {
    let best = null;
    for (let i = 0; i < 3000; i++) {
      const len = Math.min(lo, hi) + 1 + ((Math.random() * (hi >= 7 ? 6 : 3)) | 0);
      const scr = RC.scramble(len);
      const d = crossDepth(new Cube().apply(scr));
      if (d >= lo && d <= hi) return { scr, depth: d };
      if (!best || d > best.depth) best = { scr, depth: d };
    }
    return best;
  }
  // gêne des mouvements (doigts) : R et U faciles, B difficile
  const COST = { R: 0, U: 0, F: 0.35, L: 0.45, D: 0.5, B: 1.4 };
  const AXIS = { U: 1, D: 1, F: 2, B: 2, R: 0, L: 0 };
  const ORDER = { U: 0, D: 1, F: 2, B: 3, R: 4, L: 5 };
  function scoreOf(toks) { return toks.reduce((s, t) => s + COST[t.base] + (t.q === 2 ? 0.15 : 0), 0); }
  // toutes les solutions les plus courtes, triées de la plus facile à la plus dure
  function solveCross(cube, max) {
    const D = crossTable();
    const s0 = crossSlots(cube);
    const depth = D[enc(s0)];
    const sols = [];
    const path = [];
    (function dfs(s, d) {
      if (sols.length >= 3000) return;
      if (d === 0) { sols.push(path.map(t => ({ base: t.base, q: t.q }))); return; }
      for (let k = 0; k < FACE_MOVES.length; k++) {
        const t = FACE_MOVES[k], prev = path[path.length - 1];
        if (prev && (prev.base === t.base || (AXIS[prev.base] === AXIS[t.base] && ORDER[prev.base] > ORDER[t.base]))) continue;
        const tr = TRANS[k], n = [tr[s[0]], tr[s[1]], tr[s[2]], tr[s[3]]];
        if (D[enc(n)] !== d - 1) continue;
        path.push(t); dfs(n, d - 1); path.pop();
      }
    })(s0, depth);
    sols.sort((a, b) => scoreOf(a) - scoreOf(b));
    return { depth, count: sols.length, sols: sols.slice(0, max || 3) };
  }
  // détail coup par coup : quelles arêtes blanches sont bien placées entre elles (à un tour de D près)
  function crossSteps(cube, toks) {
    const c = cube.clone(), out = [];
    const placed = () => {
      let best = [];
      for (let k = 0; k < 4; k++) {
        const d = c.clone(); if (k) d.turn({ base: 'D', q: k });
        const ok = CROSS.filter(i => d.m[i].join() === ID);
        if (ok.length > best.length) best = ok;
      }
      return best;
    };
    let before = placed();
    for (const t of toks) {
      c.turn(t);
      const now = placed();
      out.push({ tok: t, gained: now.filter(i => !before.includes(i)).map(edgeName), lost: before.filter(i => !now.includes(i)).map(edgeName), n: now.length });
      before = now;
    }
    return out;
  }
  const edgeName = i => 'blanc-' + FACE_NAME[CUBIES[i].faces.find(f => f !== 'D')];

  /* ================= F2L (sans jamais tourner le cube) ================= */
  const SLOTS4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, z]) => ({
    corner: CUBIES.findIndex(c => c.h.join() === [x, -1, z].join()),
    edge: CUBIES.findIndex(c => c.h.join() === [x, 0, z].join()),
    h: [x, -1, z],
    name: FACE_NAME[z > 0 ? 'F' : 'B'] + '-' + FACE_NAME[x > 0 ? 'R' : 'L'],
    where: (z > 0 ? 'avant' : 'arrière') + '-' + (x > 0 ? 'droit' : 'gauche')
  }));
  const FR = SLOTS4[0];
  const PRE = ['R', "R'", 'L', "L'", 'F', "F'", 'B', "B'", 'U', "U'", 'U2'].map(s => parse(s)[0]);
  const det = m => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  // les 8 symétries qui gardent le blanc en bas : 4 rotations autour de l'axe vertical + 4 miroirs
  const SYMS = [];
  [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([a, b]) => {
    SYMS.push([a, 0, -b, 0, 1, 0, b, 0, a]);   // rotation
    SYMS.push([a, 0, b, 0, 1, 0, b, 0, -a]);   // miroir
  });
  const OPP = { R: 'L', L: 'R', U: 'D', D: 'U', F: 'B', B: 'F' };
  const ROT_OF_AXIS = ['x', 'y', 'z'];
  // réécrit un algo pour un autre emplacement (symétrie G) avec seulement des mouvements de faces :
  // les doubles couches (r, d…) et les rotations (x, y…) sont remplacées pour que le cube ne tourne jamais
  function mapAlg(toks, G) {
    let frame = G.slice();
    const out = [];
    for (const t of toks) {
      let rot = null;
      if ('xyz'.includes(t.base)) rot = t;
      else if (t.base === t.base.toLowerCase()) {
        const F = t.base.toUpperCase(), [axis, sign] = MOVES[t.base], rs = MOVES[ROT_OF_AXIS[axis]][1];
        out.push(faceMove(frame, OPP[F], t.q));
        rot = { base: ROT_OF_AXIS[axis], q: ((t.q * sign * rs) % 4 + 4) % 4 };
      } else { out.push(faceMove(frame, t.base, t.q)); continue; }
      const [axis, sign] = MOVES[rot.base];
      frame = mulMat(frame, rotQ(axis, -sign * rot.q));
    }
    return RC.simplify(out.filter(Boolean));
  }
  function faceMove(frame, base, q) {
    return { base: faceOf(mulVec(frame, NORMAL[base])), q: det(frame) < 0 ? (4 - q) % 4 : q };
  }
  const slotKey = (c, p) => ROT_INDEX[c.m[p.corner].join()] + ',' + ROT_INDEX[c.m[p.edge].join()];

  // pour chaque emplacement : état des 2 pièces -> algos (version adaptée de l'algo du cas)
  function library(list, algOf) {
    const libs = SLOTS4.map(() => ({}));
    for (const cs of list) {
      const base = parse(algOf(cs));
      for (const G of SYMS) {
        const h = mulVec(G, FR.h).join();
        const k = SLOTS4.findIndex(p => p.h.join() === h);
        const toks = mapAlg(base, G);
        const c = new Cube().apply(RC.invertToks(toks));
        const key = slotKey(c, SLOTS4[k]);
        const arr = libs[k][key] || (libs[k][key] = []);
        if (!arr.some(x => format(x.toks) === format(toks))) arr.push({ cs, toks, mirror: det(G) < 0, same: G.join() === ID });
      }
    }
    return libs;
  }
  const solved = (c, i) => c.m[i].join() === ID;
  function intact(c, needPairs) {
    return CROSS.every(i => solved(c, i)) && needPairs.every(p => solved(c, p.corner) && solved(c, p.edge));
  }
  const pairSolved = (c, p) => solved(c, p.corner) && solved(c, p.edge);
  const W = { R: 0, U: 0, F: 0.15, L: 0.2, D: 0.5, B: 0.6 };
  const costOf = toks => toks.reduce((a, t) => a + 1 + W[t.base], 0);

  // le plus court : [préparation ≤ maxPre] + [U] + algo adapté à l'emplacement
  function bestForPair(cube, pair, done, lib, maxPre) {
    let best = null;
    const c = cube.clone(), path = [];
    const tryHere = () => {
      for (let b = 0; b < 4; b++) {
        if (b) c.turn({ base: 'U', q: 1 });
        const hits = lib[slotKey(c, pair)];
        if (hits) for (const hit of hits) {
          const toks = RC.simplify(path.concat(b ? [{ base: 'U', q: b }] : [], hit.toks));
          const cost = costOf(toks) + (path.length ? 0.3 : 0);
          if (best && cost >= best.cost) continue;
          const chk = cube.clone().apply(toks);
          if (!intact(chk, done.concat([pair]))) continue;
          best = { toks, cost, cs: hit.cs, alg: hit.toks, mirror: hit.mirror, same: hit.same };
        }
      }
      c.turn({ base: 'U', q: 1 }); // retour après 4 quarts
    };
    (function dfs(depth) {
      if (!path.length || intact(c, done)) tryHere();
      if (depth === 0) return;
      for (const t of PRE) {
        const prev = path[path.length - 1];
        if (prev && prev.base === t.base) continue;
        if (!path.length && t.base === 'U') continue; // un U au début = déjà essayé
        c.turn(t); path.push(t);
        dfs(depth - 1);
        path.pop(); c.turn({ base: t.base, q: 4 - t.q });
      }
    })(maxPre);
    return best;
  }

  // résout les 4 paires, en choisissant à chaque fois la plus rapide. Le cube n'est jamais tourné.
  function solveF2L(cube, list, algOf) {
    const lib = library(list, algOf);
    const c = cube.clone().normalize();
    const steps = [], done = SLOTS4.filter(p => pairSolved(c, p));
    let guard = 0;
    while (done.length < 4 && guard++ < 8) {
      let best = null, bestPair = null;
      for (const maxPre of [3, 4]) {
        for (const p of SLOTS4) {
          if (done.includes(p)) continue;
          const b = bestForPair(c, p, done, lib[SLOTS4.indexOf(p)], maxPre);
          if (b && (!best || b.cost < best.cost)) { best = b; bestPair = p; }
        }
        if (best) break;
      }
      if (!best) return { steps, failed: true };
      c.apply(best.toks);
      const also = SLOTS4.filter(p => !done.includes(p) && p !== bestPair && pairSolved(c, p));
      done.push(bestPair, ...also);
      steps.push(Object.assign(best, { pair: bestPair.name, where: bestPair.where, bonus: also.map(p => p.name) }));
    }
    return { steps, failed: done.length < 4 };
  }

  const api = { crossDepth, crossScramble, mapAlg, SYMS, solveCross, crossSteps, solveF2L, crossTable, frameOf, scoreOf, FACE_NAME, CROSS, SLOTS4 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SOLVE = api;
})(typeof window !== 'undefined' ? window : this);
