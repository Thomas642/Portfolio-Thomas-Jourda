# Sources des vues 3D

Deux fichiers compilés, chargés seulement quand ils servent :

- `assets/rack3d.js` (visite guidée) : `rack3d.js` (baie Three.js) et `rack3d-entry.js` (contenu FR/EN, interface).
- `assets/scene3d.js` (pages de projets, chargé à l'approche du schéma) : `scene3d.js` (moteur commun : nœuds,
  liaisons, paquets animés), `scenes.js` (les six scènes, textes FR/EN) et `scenes-entry.js` (interface ajoutée
  au-dessus du schéma 2D).

Les versions de Three.js et d'esbuild sont figées dans `package.json` et `package-lock.json`, à la racine du dépôt :

```sh
npm ci          # installe exactement les versions verrouillées
npm run build   # recompile assets/rack3d.js et assets/scene3d.js
npm run check   # vérifications du site (tools/check_site.py)
```

Après une recompilation, incrémenter le paramètre `?v=` des pages pour que les navigateurs rechargent les fichiers.

Three.js est distribué sous licence MIT (mention conservée en fin de chaque fichier compilé).
Sans WebGL, ou avec « réduire les animations », la 3D n'est pas chargée : la visite affiche son illustration
et les pages de projets gardent leur schéma 2D, lisible par les lecteurs d'écran et imprimé tel quel.
