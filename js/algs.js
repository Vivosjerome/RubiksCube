/* Algorithmes OLL / PLL (numérotation standard). Le 1er algo de chaque liste est le plus utilisé (référence : jperm.net), les suivants sont des variantes courantes.
   Les F2L sont générés et vérifiés par tools/build.js -> js/f2l.js */
(function (root) {
  'use strict';

  const OLL = [
    // [numéro, groupe, algos]
    [1, 'Point', ["R U2 R2 F R F' U2 R' F R F'", "R U B' R B R2 U' R' F R F'"]],
    [2, 'Point', ["r U r' U2 r U2 R' U2 R U' r'", "F R U R' U' F' f R U R' U' f'", "R U' R2 D' r U r' D R2 U R'"]],
    [3, 'Point', ["r' R2 U R' U r U2 r' U M'", "f R U R' U' f' U' F R U R' U' F'"]],
    [4, 'Point', ["M U' r U2 r' U' R U' R' M'", "f R U R' U' f' U F R U R' U' F'"]],
    [17, 'Point', ["F R' F' R2 r' U R U' R' U' M'", "R U R' U R' F R F' U2 R' F R F'"]],
    [18, 'Point', ["r U R' U R U2 r2 U' R U' R' U2 r", "R U2 R2 F R F' U2 M' U R U' r'"]],
    [19, 'Point', ["r' R U R U R' U' M' R' F R F'", "M U R U R' U' M' R' F R F'"]],
    [20, 'Point', ["r U R' U' M2 U R U' R' U' M'", "M U R U R' U' M2 U R U' r'"]],
    [5, 'Carré', ["l' U2 L U L' U l", "r' U2 R U R' U r"]],
    [6, 'Carré', ["r U2 R' U' R U' r'", "l U2 L' U' L U' l'"]],
    [7, 'Petit éclair', ["r U R' U R U2 r'"]],
    [8, 'Petit éclair', ["l' U' L U' L' U2 l", "r' U' R U' R' U2 r"]],
    [11, 'Petit éclair', ["r U R' U R' F R F' R U2 r'", "M R U R' U R U2 R' U M'"]],
    [12, 'Petit éclair', ["M' R' U' R U' R' U2 R U' R r'", "F R U R' U' F' U F R U R' U' F'"]],
    [39, 'Grand éclair', ["L F' L' U' L U F U' L'", "R U R' F' U' F U R U2 R'"]],
    [40, 'Grand éclair', ["R' F R U R' U' F' U R"]],
    [9, 'Poisson', ["R U R' U' R' F R2 U R' U' F'"]],
    [10, 'Poisson', ["R U R' U R' F R F' R U2 R'"]],
    [35, 'Poisson', ["R U2 R2 F R F' R U2 R'"]],
    [37, 'Poisson', ["F R' F' R U R U' R'", "F R U' R' U' R U R' F'"]],
    [13, 'Cavalier', ["F U R U' R2 F' R U R U' R'", "r U' r' U' r U r' F' U F"]],
    [14, 'Cavalier', ["R' F R U R' F' R F U' F'"]],
    [15, 'Cavalier', ["l' U' l L' U' L U l' U l", "r' U' r R' U' R U r' U r"]],
    [16, 'Cavalier', ["r U r' R U R' U' r U' r'"]],
    [29, 'Bizarre', ["R U R' U' R U' R' F' U' F R U R'", "M U R U R' U' R' F R F' M'"]],
    [30, 'Bizarre', ["F R' F R2 U' R' U' R U R' F2", "F U R U2 R' U' R U2 R' U' F'"]],
    [41, 'Bizarre', ["R U R' U R U2 R' F R U R' U' F'"]],
    [42, 'Bizarre', ["R' U' R U' R' U2 R F R U R' U' F'"]],
    [31, 'P', ["R' U' F U R U' R' F' R"]],
    [32, 'P', ["L U F' U' L' U L F L'", "S R U R' U' R' F R f'"]],
    [43, 'P', ["F' U' L' U L F", "R' U' F' U F R"]],
    [44, 'P', ["F U R U' R' F'", "f R U R' U' f'"]],
    [33, 'T', ["R U R' U' R' F R F'"]],
    [45, 'T', ["F R U R' U' F'"]],
    [34, 'C', ["R U R2 U' R' F R U R U' F'"]],
    [46, 'C', ["R' U' R' F R F' U R"]],
    [36, 'W', ["L' U' L U' L' U L U L F' L' F", "R' U' R U' R' U R U R B' R' B"]],
    [38, 'W', ["R U R' U R U' R' U' R' F R F'"]],
    [28, 'Coins orientés', ["r U R' U' r' R U R U' R'", "M' U M U2 M' U M"]],
    [57, 'Coins orientés', ["R U R' U' M' U R U' r'"]],
    [47, 'Grand L', ["R' U' R' F R F' R' F R F' U R", "F' L' U' L U L' U' L U F"]],
    [48, 'Grand L', ["F R U R' U' R U R' U' F'"]],
    [49, 'Grand L', ["r U' r2 U r2 U r2 U' r", "R B' R2 F R2 B R2 F' R"]],
    [50, 'Grand L', ["r' U r2 U' r2 U' r2 U r'", "R' F R2 B' R2 F' R2 B R'"]],
    [53, 'Grand L', ["l' U2 L U L' U' L U L' U l", "r' U' R U' R' U R U' R' U2 r"]],
    [54, 'Grand L', ["r U2 R' U' R U R' U' R U' r'", "r U R' U R U' R' U R U2 r'"]],
    [51, 'Ligne', ["F U R U' R' U R U' R' F'", "f R U R' U' R U R' U' f'"]],
    [52, 'Ligne', ["R U R' U R U' B U' B' R'", "R' F' U' F U' R U R' U R"]],
    [55, 'Ligne', ["R' F R U R U' R2 F' R2 U' R' U R U R'", "R U2 R2 U' R U' R' U2 F R F'"]],
    [56, 'Ligne', ["r' U' r U' R' U R U' R' U R r' U r", "F R U R' U' R F' r U R' U' r'"]],
    [21, 'Croix (OCLL)', ["R U2 R' U' R U R' U' R U' R'", "R U R' U R U' R' U R U2 R'"]],
    [22, 'Croix (OCLL)', ["R U2 R2 U' R2 U' R2 U2 R"]],
    [23, 'Croix (OCLL)', ["R2 D' R U2 R' D R U2 R", "R2 D R' U2 R D' R' U2 R'"]],
    [24, 'Croix (OCLL)', ["r U R' U' r' F R F'"]],
    [25, 'Croix (OCLL)', ["F' r U R' U' r' F R", "R' F R B' R' F' R B"]],
    [26, 'Croix (OCLL)', ["R U2 R' U' R U' R'", "R' U' R U' R' U2 R"]],
    [27, 'Croix (OCLL)', ["R U R' U R U2 R'"]]
  ].map(([n, group, algs]) => ({ id: 'oll' + n, set: 'oll', num: n, name: 'OLL ' + n, group, algs }));

  const PLL = [
    ['Ua', 'Arêtes seules', ["M2 U M U2 M' U M2", "R U' R U R U R U' R' U' R2"]],
    ['Ub', 'Arêtes seules', ["M2 U' M U2 M' U' M2", "R2 U R U R' U' R' U' R' U R'"]],
    ['H', 'Arêtes seules', ["M2 U M2 U2 M2 U M2"]],
    ['Z', 'Arêtes seules', ["M' U M2 U M2 U M' U2 M2", "M2 U M2 U M' U2 M2 U2 M'"]],
    ['Aa', 'Coins seuls', ["x L2 D2 L' U' L D2 L' U L'", "x R' U R' D2 R U' R' D2 R2 x'"]],
    ['Ab', 'Coins seuls', ["x' L2 D2 L U L' D2 L U' L", "x R2 D2 R U R' D2 R U' R x'"]],
    ['E', 'Coins seuls', ["x' L' U L D' L' U' L D L' U' L D' L' U L D", "x' R U' R' D R U R' D' R U R' D R U' R' D' x", "l' U R D' R' U' R D R' U' R D' R' U R D", "x R' U R D' R' U' R D R' U' R D' R' U R D x'", "R2 U R' U' y R U R' U' R U R' U' R U R' y' R U' R2"]],
    ['T', 'Échange adjacent', ["R U R' U' R' F R2 U' R' U' R U R' F'"]],
    ['F', 'Échange adjacent', ["R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"]],
    ['Ja', 'Échange adjacent', ["x R2 F R F' R U2 r' U r U2", "R' U L' U2 R U' R' U2 R L", "L' U' L F L' U' L U L F' L2 U L"]],
    ['Jb', 'Échange adjacent', ["R U R' F' R U R' U' R' F R2 U' R'"]],
    ['Ra', 'Échange adjacent', ["R U' R' U' R U R D R' U' R D' R' U2 R'"]],
    ['Rb', 'Échange adjacent', ["R2 F R U R U' R' F' R U2 R' U2 R"]],
    ['Ga', 'Échange adjacent', ["R2 U R' U R' U' R U' R2 U' D R' U R D'"]],
    ['Gb', 'Échange adjacent', ["R' U' R U D' R2 U R' U R U' R U' R2 D"]],
    ['Gc', 'Échange adjacent', ["R2 U' R U' R U R' U R2 U D' R U' R' D"]],
    ['Gd', 'Échange adjacent', ["R U R' U' D R2 U' R U' R' U R' U R2 D'"]],
    ['V', 'Échange diagonal', ["R' U R' U' y R' F' R2 U' R' U R' F R F", "R U' R U R' D R D' R U' D R2 U R2 D' R2"]],
    ['Y', 'Échange diagonal', ["F R U' R' U' R U R' F' R U R' U' R' F R F'"]],
    ['Na', 'Échange diagonal', ["R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'"]],
    ['Nb', 'Échange diagonal', ["R' U R U' R' F' U' F R U R' F R' F' R U' R"]]
  ].map(([n, group, algs]) => ({ id: 'pll' + n, set: 'pll', num: n, name: n + ' perm', group, algs }));

  const api = { OLL, PLL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ALGS = api;
})(typeof window !== 'undefined' ? window : this);
