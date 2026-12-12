# CFOP — Réapprendre le Rubik's Cube

App mobile (PWA, sans installation de dépendances) pour se remettre la méthode Fridrich en tête :

- **Notation** : chaque mouvement (R, L, U, D, F, B, M, E, S, r, l, u, d, f, b, x, y, z, avec ' et 2) animé en 3D + les triggers (sexy move, sledgehammer, sune…).
- **Méthode** : croix, F2L, OLL/PLL en 2 temps, conseils.
- **Algos** : 41 F2L, 57 OLL, 21 PLL, chacun avec un schéma, un cube 3D animé pas à pas (lecture, pause, avancer, reculer, vitesse) et des algos alternatifs. Pour OLL/PLL, le premier algo est le plus utilisé (référence jperm.net) ; les F2L sont des algos « humains » connus.
- **Mes algos** : sur chaque cas, « J'utilise un autre algo » permet de taper l'algo qu'on a appris. L'app vérifie qu'il résout bien ce cas (sinon elle dit lequel il résout) et l'utilise partout, révision comprise.
- **Progression** : chaque cas « À apprendre / En cours / Appris » (enregistré sur le téléphone).
- **Révision** : cartes mémoire qui ressortent plus souvent les cas que tu rates.
- **Exercices / sens des mouvements** : quiz (le cube fait un mouvement, tu trouves lequel, avec un filtre « les pièges : L D B ») et petites séquences à faire sur ton vrai cube, puis comparer avec le résultat.
- **Exercices / croix en boucle** : petits mélanges qui s'enchaînent (facile 2-4, moyen 5-6, difficile 7-8 coups), objectif affiché, chrono, puis la croix la plus courte expliquée coup par coup.
- **Exercices / croix et F2L** : un mélange en gros, le patron pour vérifier ton cube, puis la croix blanche la plus courte (calculée par recherche exhaustive, coup par coup) et les 4 paires F2L sans jamais tourner le cube (les algos de l'app sont adaptés à chaque emplacement, en miroir si besoin), animées.
- **Chrono** : mélanges aléatoires de 20 mouvements, patron du mélange, inspection 15 s, ao5 / ao12, +2 / DNF. Pendant la résolution, toucher n'importe où sur l'écran arrête le chrono.

## Lancer

```
python serve.py
```

Puis ouvre l'adresse « Sur le téléphone » (même Wi-Fi). Dans le navigateur du téléphone : menu → « Ajouter à l'écran d'accueil ».
Pour le mode hors-ligne complet, l'app doit être servie en HTTPS (par exemple avec GitHub Pages).

## Vérifier / régénérer les algos

```
node tools/build.js
```

Le script vérifie que chaque OLL et PLL est valide (elle ne casse pas le F2L et chaque cas est différent). Il génère aussi les 41 F2L dans `js/f2l.js` à partir d'une liste d'algos humains (un algo calculé n'est utilisé que si aucun ne convient) ; un cas garde toujours son numéro, pour ne pas mélanger la progression enregistrée. Les schémas sont calculés à partir des algos eux-mêmes, donc ils correspondent toujours à l'algo affiché.
