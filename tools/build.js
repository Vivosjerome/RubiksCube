// Vérifie les OLL/PLL et génère les 41 F2L (js/f2l.js).  Usage : node tools/build.js
'use strict';
const fs = require('fs');
const path = require('path');
const RC = require('../js/cube.js');
const { OLL, PLL } = require('../js/algs.js');
const { Cube, CUBIES, parse, format, invertToks, simplify, ROT_INDEX } = RC;

const M = require('../js/match.js');
const { isLL, caseOf, f2lIntact, CORNER, EDGE, pairKeyAUF } = M;
function classKey(alg, orientOnly) { return M.keyOf(alg, orientOnly ? 'oll' : 'pll').key; }

let errors = 0;
function check(list, kind) {
  const seen = {};
  for (const cs of list) {
    cs.algs.forEach((alg, ai) => {
      const c = caseOf(alg);
      if (!f2lIntact(c)) { console.log(`✗ ${cs.name} algo ${ai + 1} casse le F2L : ${alg}`); errors++; return; }
      const sm = c.stickerMap();
      const allYellow = Object.keys(sm).filter(k => k.endsWith('|U')).every(k => sm[k].color === 'U');
      if (kind === 'oll' && allYellow) { console.log(`✗ ${cs.name} algo ${ai + 1} n'est pas une OLL`); errors++; return; }
      if (kind === 'pll' && !allYellow) { console.log(`✗ ${cs.name} algo ${ai + 1} n'est pas une PLL`); errors++; return; }
      const key = classKey(alg, kind === 'oll');
      if (ai === 0) {
        if (seen[key]) { console.log(`✗ ${cs.name} même cas que ${seen[key]}`); errors++; }
        seen[key] = cs.name; cs._key = key;
      } else if (key !== cs._key) { console.log(`✗ ${cs.name} algo ${ai + 1} résout un autre cas : ${alg}`); errors++; }
    });
  }
  console.log(`${kind.toUpperCase()} : ${Object.keys(seen).length} cas distincts`);
}
check(OLL, 'oll');
check(PLL, 'pll');

// ---------- Génération F2L (emplacement avant-droit) ----------
const F2L_IDX = CUBIES.map((c, i) => i).filter(i => !isLL(i) && CUBIES[i].type !== 'center');
const key12 = m => F2L_IDX.map(i => String.fromCharCode(65 + ROT_INDEX[m[i].join()])).join('');

// Tous les cas : coin (5 places x 3 orientations) x arête (5 places x 2)
const cornerPlaces = ['1,1,1', '-1,1,1', '-1,1,-1', '1,1,-1', '1,-1,1'];
const edgePlaces = ['0,1,1', '-1,1,0', '0,1,-1', '1,1,0', '1,0,1'];
const rotsTo = (h, places) => RC.ROTATIONS.filter(R => places.includes(RC.mulVec(R, h).join()));
const cases = {};
for (const Rc of rotsTo(CUBIES[CORNER].h, cornerPlaces)) for (const Re of rotsTo(CUBIES[EDGE].h, edgePlaces)) {
  const c = new Cube(); c.m[CORNER] = Rc; c.m[EDGE] = Re;
  const k = pairKeyAUF(c);
  if (!cases[k]) cases[k] = c;
}
const solvedKey = pairKeyAUF(new Cube());
delete cases[solvedKey];
console.log('F2L : ' + Object.keys(cases).length + ' cas');

// Table de rencontre au milieu
const GEN = ['R', 'U', 'F'].flatMap(b => [1, 3, 2].map(q => ({ base: b, q })));
function dfs(start, depth, cb) {
  const seq = [];
  (function rec(c, d) {
    cb(c, seq);
    if (d === depth) return;
    for (const t of GEN) {
      if (seq.length && seq[seq.length - 1].base === t.base) continue;
      seq.push(t); rec(c.clone().turn(t), d + 1); seq.pop();
    }
  })(start, 0);
}
const DEPTH = 6;
const table = new Map();
dfs(new Cube(), DEPTH, (c, seq) => {
  const k = key12(c.m); let a = table.get(k);
  if (!a) table.set(k, (a = []));
  if (a.length < 12) a.push(seq.slice());
});

// "Coût" d'exécution approximatif : nombre de mouvements, F/B/L et rotations plus lents
function score(toks) {
  let s = 0; let first = true;
  for (const t of toks) {
    const lead = first; first = false;
    if (lead && t.base === 'U') { s += 0.3; continue; }
    if ('xyz'.includes(t.base)) { s += lead ? 0.5 : 0.9; continue; }
    s += 1;
    if (t.base === 'F' || t.base === 'B') s += 0.45;
    if (t.base === 'L' || t.base === 'D') s += 0.2;
    if ('ud'.includes(t.base)) s += 0.5;
    if (t.q === 2 && t.base !== 'U') s += 0.35;
  }
  return s;
}
function solve(c) {
  const sols = [];
  dfs(c, DEPTH, (s, seq) => {
    const list = table.get(key12(s.m)); if (!list) return;
    for (const z of list) {
      let t = simplify(seq.concat(invertToks(z)));
      while (t.length && t[t.length - 1].base === 'U') t.pop();
      sols.push(t);
    }
  });
  const uniq = {};
  for (const t of sols) uniq[format(t)] = t;
  return Object.values(uniq).sort((a, b) => score(a) - score(b)).slice(0, 3).map(format);
}

// Algos "humains" connus (emplacement avant-droit), préférés aux algos calculés
const KNOWN = ["U R U' R'", "U' F' U F", "y' U' L' U L", "F' U' F", "y' L' U' L", "R U R'", "U' R U R' U2 R U' R'", "U F' U' F U2 F' U F", "d R' U' R U2 R' U R", "y' U L' U' L U2 L' U L", "U' R U2 R' U2 R U' R'", "U F' U2 F U2 F' U F", "d R' U2 R U2 R' U R", "y' U L' U2 L U2 L' U L", "U' R U' R' U F' U' F", "U' R U' R' d R' U' R", "U F' U F U' R U R'", "d R' U R U' R U R'", "U' R U R' U R U R'", "U F' U' F U' F' U' F", "d R' U' R U' R' U' R", "y' U L' U' L U' L' U' L", "U' R U2 R' U F' U' F", "U' R U2 R' d R' U' R", "U F' U2 F U' R U R'", "d R' U2 R U' R U R'", "R U' R' U R U' R' U2 R U' R'", "F' U F U' F' U F U2 F' U F", "y' L' U L U' L' U L U2 L' U L", "d R' U R U' R' U' R", "U F' U F U' F' U' F", "y' U L' U L U' L' U' L", "U' R U' R' U R U R'", "U F' U F U' F' U' F", "R U' R' U2 F' U' F", "R U' R' U2 y' R' U' R", "F' U F U2 R U R'", "y' R' U R U2 y R U R'", "R U2 R' U' R U R'", "F' U2 F U F' U' F", "y' R' U2 R U R' U' R", "U R U2 R' U R U' R'", "U' F' U2 F U' F' U F", "y' U' R' U2 R U' R' U R", "U2 R U R' U R U' R'", "U2 F' U' F U' F' U F", "y' U2 R' U' R U' R' U R", "U R U' R' U' R U' R' U R U' R'", "U2 R2 U2 R' U' R U' R2", "U' F' U F U F' U F U' F' U F", "F U R U' R' F' R U' R'", "R U R' U2 R U R' U' R U R'", "U F' U' F U2 F' U' F U F' U' F", "U' R' F R F' R U R'", "U R U' R' F R' F' R", "R U' R' U R U' R'", "F' U F U' F' U F", "y' R' U R U' R' U R", "R U R' U' R U R'", "F' U' F U F' U' F", "y' R' U' R U R' U' R", "U' R' F R F' R U' R'", "U F R' F' R F' U F", "U R U' R' U R U' R' U R U' R'", "R U R' U' R U R' U' R U R'", "F' U' F U F' U' F U F' U' F", "U' R U' R' U2 R U' R'", "U F' U F U2 F' U F", "d R' U R U2 R' U R", "U R U R' U2 R U R'", "U' F' U' F U2 F' U' F", "y' U' R' U' R U2 R' U' R", "U' R U R' U F' U' F", "U' R U R' d R' U' R", "U F' U' F U' R U R'", "U F' U' F d' F U F'", "R2 U2 F R2 F' U2 R' U R'", "R U2 R U R' U R U2 R2", "R U' R' U' R U R' U2 R U' R'", "R U' R' U R U2 R' U R U' R'", "R U R' U' R U2 R' U' R U R'", "F' U F U' F' U2 F U' F' U F", "R U' R' U2 R U R'", "R U' R' U' R U R' U2 R U' R'", "R U R' U2 R U' R' U R U R'", "r U' r' U2 r U r' R U R'", "R U' R' U F' U2 F U2 F' U F", "R' F R F' R U' R' U R U' R' U2 R U' R'", "R U' R' U F' U F", "R U R' U' F R' F' R", "R U' R' U F' U' F U' F' U' F", "R U' R' d R' U2 R U2 R' U R", "R U' R' U' R U R' U2 R U' R'", "R U R' U' U' R U R' U' R U R'", "U' R U R' U R U' R' U' R U' R'", "R U2 R U R' U R U2 R2", "U' F' U' F U F' U' F", "U F' U F U' F' U' F", "U2 F' U F U F' U2 F", "R U2 R' U R U' R'", "R U R' U' R U' R' U2 R U' R'", "F' U2 F U' F' U F", "U' R U2 R' U R U R'", "U F' U2 F U' F' U' F", "U2 R U' R' U' R U R'", "U2 F' U F U F' U' F", "R U R' U' U' R U R' U' R U R'", "U' R U' R' U R U' R' U R U R'", "U R U' R' U' F' U F", "U2 R U' R' U' F' U F", "U' F' U F U R U' R'", "R' D' R U' R' D R U R U' R'", "U F' U2 F U' F' U F", "U' R U2 R' U R U' R'", "R U' R' U F' U F U' F' U F", "R U F R U R' U' F' R'", "R U R' U' R U' R' U2 F' U' F"];

const byCase = {};
for (const alg of KNOWN) {
  const c = caseOf(alg);
  if (!f2lIntact(c, [CORNER, EDGE])) continue;
  const k = pairKeyAUF(c);
  if (!cases[k]) continue;
  (byCase[k] = byCase[k] || []).push(format(simplify(parse(alg))));
}

function describe(c) {
  const cp = RC.mulVec(c.m[CORNER], CUBIES[CORNER].h), ep = RC.mulVec(c.m[EDGE], CUBIES[EDGE].h);
  const cIn = cp[1] === -1, eIn = ep[1] === 0;
  if (!cIn && !eIn) {
    const wn = RC.mulVec(c.m[CORNER], RC.NORMAL.D); // direction du blanc
    return wn[1] === 1 ? 'Coin blanc en haut' : 'Coin et arête en haut';
  }
  if (cIn && !eIn) return 'Coin en bas, arête en haut';
  if (!cIn && eIn) return 'Coin en haut, arête en bas';
  return 'Coin et arête dans le slot';
}
const ORDER = ['Coin et arête en haut', 'Coin blanc en haut', 'Coin en bas, arête en haut', 'Coin en haut, arête en bas', 'Coin et arête dans le slot'];

const out = [];
const t0 = Date.now();
for (const k of Object.keys(cases)) {
  const gen = solve(cases[k]);
  const known = (byCase[k] || []).sort((a, b) => score(parse(a)) - score(parse(b)));
  const algs = [];
  for (const a of known) if (!algs.includes(a) && algs.length < 4) algs.push(a);
  if (!algs.length) for (const a of gen) if (algs.length < 2) algs.push(a);
  if (!known.length) console.log('  (pas d\'algo humain connu, algo calculé : ' + algs[0] + ')');
  if (!algs.length) { console.log('✗ aucun algo pour ' + k); errors++; continue; }
  // vérification finale
  for (const a of algs) { const c = caseOf(a); if (!f2lIntact(c, [CORNER, EDGE]) || pairKeyAUF(c) !== k) { console.log('✗ F2L invalide ' + a); errors++; } }
  out.push({ key: k, group: describe(caseOf(algs[0])), algs, len: score(parse(algs[0])) });
}
// Numéros stables : un cas garde le numéro qu'il avait dans l'ancien js/f2l.js (la progression enregistrée en dépend)
const prevNum = {};
try {
  delete require.cache[require.resolve('../js/f2l.js')];
  for (const cs of require('../js/f2l.js')) prevNum[pairKeyAUF(caseOf(cs.algs[0]))] = cs.num;
} catch (e) { }
out.forEach(o => { o.num = prevNum[o.key]; });
const used = new Set(out.map(o => o.num).filter(Boolean));
let nextNum = 1;
out.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.len - b.len);
out.forEach(o => { if (!o.num) { while (used.has(nextNum)) nextNum++; o.num = nextNum; used.add(nextNum); } });
out.sort((a, b) => a.num - b.num);
const F2L = out.map(o => ({ id: 'f2l' + o.num, set: 'f2l', num: o.num, name: 'F2L ' + o.num, group: o.group, algs: o.algs }));
fs.writeFileSync(path.join(__dirname, '../js/f2l.js'),
  '/* Généré par tools/build.js — ne pas modifier à la main */\n(function (root) {\n  const F2L = ' + JSON.stringify(F2L, null, 1) +
  ';\n  if (typeof module !== "undefined" && module.exports) module.exports = F2L; else root.F2L = F2L;\n})(typeof window !== "undefined" ? window : this);\n');
console.log(`F2L générés : ${F2L.length} (${Date.now() - t0} ms), dont ${Object.keys(byCase).length} avec algo connu`);
console.log(errors ? `${errors} erreur(s)` : 'Tout est valide ✓');
process.exitCode = errors ? 1 : 0;
