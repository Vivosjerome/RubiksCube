# CFOP — Réapprendre le Rubik's Cube

App mobile (PWA, sans installation de dépendances) pour se remettre la méthode Fridrich en tête :

- **Notation** : chaque mouvement (R, L, U, D, F, B, M, E, S, r, l, u, d, f, b, x, y, z, avec ' et 2) animé en 3D + les triggers (sexy move, sledgehammer, sune…).
- **Méthode** : croix, F2L, OLL/PLL en 2 temps, conseils.
- **Algos** : 41 F2L, 57 OLL, 21 PLL, chacun avec un schéma, un cube 3D animé pas à pas (lecture, pause, avancer, reculer, vitesse) et des algos alternatifs.
- **Progression** : chaque cas « À apprendre / En cours / Appris » (enregistré sur le téléphone).
- **Révision** : cartes mémoire qui ressortent plus souvent les cas que tu rates.
- **Chrono** : mélanges aléatoires de 20 mouvements, patron du mélange, inspection 15 s, ao5 / ao12, +2 / DNF.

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

Le script vérifie que chaque OLL et PLL est valide (elle ne casse pas le F2L et chaque cas est différent). Il génère aussi les 41 F2L dans `js/f2l.js`. Les schémas sont calculés à partir des algos eux-mêmes, donc ils correspondent toujours à l'algo affiché.
