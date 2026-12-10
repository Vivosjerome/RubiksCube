/* Reconnaissance de cas : à quel cas F2L / OLL / PLL correspond un algo (à l'AUF près).
   Utilisé par l'app (vérifier les algos saisis) et par tools/build.js. */
(function (root) {
  'use strict';
  const RC = root.RC || (typeof require !== 'undefined' ? require('./cube.js') : null);
  const { Cube, CUBIES, parse, invertToks, ROT_INDEX } = RC;

  const isLL = i => CUBIES[i].h[1] === 1;
  const CORNER = CUBIES.findIndex(c => c.h.join() === '1,-1,1');
  const EDGE = CUBIES.findIndex(c => c.h.join() === '1,0,1');
  const ID = RC.I.join();

  function caseOf(alg) { return RC.preState(alg).normalize(); }
  // tout est résolu sauf la dernière couche (et les pièces "except")
  function f2lIntact(c, except) {
    return c.m.every((m, i) => isLL(i) || (except && except.includes(i)) ||
      (CUBIES[i].type === 'center' ? c.pos(i).join() === CUBIES[i].h.join() : m.join() === ID));
  }
  function llKey(c, orientOnly) {
    const sm = c.stickerMap(), out = [];
    for (const k of Object.keys(sm).sort()) {
      const [p] = k.split('|');
      if (p.split(',')[1] !== '1') continue;
      out.push(orientOnly ? (sm[k].color === 'U' ? 1 : 0) : sm[k].color);
    }
    return out.join('');
  }
  function llClassKey(inv, orientOnly) {
    let best = null;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const c = new Cube();
      if (a) c.turn({ base: 'U', q: a });
      c.apply(inv);
      if (b) c.turn({ base: 'U', q: b });
      c.normalize();
      const k = llKey(c, orientOnly);
      if (best === null || k < best) best = k;
    }
    return best;
  }
  function pairKeyAUF(c) {
    let best = null;
    for (let b = 0; b < 4; b++) {
      const d = c.clone(); if (b) d.turn({ base: 'U', q: b });
      const k = String.fromCharCode(65 + ROT_INDEX[d.m[CORNER].join()]) + String.fromCharCode(65 + ROT_INDEX[d.m[EDGE].join()]);
      if (best === null || k < best) best = k;
    }
    return best;
  }

  // Clé du cas résolu par l'algo pour un set donné, ou {error}
  function keyOf(alg, set) {
    const toks = parse(alg);
    if (!toks.length) return { error: 'Algo vide ou illisible.' };
    const c = caseOf(alg);
    if (set === 'f2l') {
      if (!f2lIntact(c, [CORNER, EDGE])) return { error: 'Cet algo ne résout pas une paire F2L dans l\'emplacement avant-droit (ou il casse le reste).' };
      return { key: pairKeyAUF(c) };
    }
    if (!f2lIntact(c)) return { error: 'Cet algo casse les deux premières couches.' };
    const sm = c.stickerMap();
    const allYellow = Object.keys(sm).filter(k => k.endsWith('|U')).every(k => sm[k].color === 'U');
    if (set === 'oll' && allYellow) return { error: 'Cet algo ne change pas l\'orientation : c\'est une PLL, pas une OLL.' };
    if (set === 'pll' && !allYellow) return { error: 'Cet algo change l\'orientation : c\'est une OLL, pas une PLL.' };
    const inv = invertToks(RC.closeRot(toks));
    return { key: llClassKey(inv, set === 'oll') };
  }

  const api = { keyOf, caseOf, f2lIntact, pairKeyAUF, llKey, CORNER, EDGE, isLL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MATCH = api;
})(typeof window !== 'undefined' ? window : this);
