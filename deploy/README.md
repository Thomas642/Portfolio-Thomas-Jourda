# Mise en ligne sur le VPS (thomas-jourda.fr)

Le site est statique : Nginx sert les fichiers, GitHub Actions les copie sur le VPS après chaque
fusion sur `main`, une fois les vérifications passées. Le VPS n'a besoin ni de Node ni de Python.

```
thomas-jourda.fr ──DNS (A)──▶ VPS (Ubuntu) ──▶ Nginx + HTTPS Let's Encrypt ──▶ /var/www/thomas-jourda.fr
                                                        ▲
        fusion sur main ──▶ GitHub Actions : vérifications ──▶ rsync par SSH (utilisateur limité)
```

**Ordre à respecter** : faire les étapes 1 à 4, puis seulement fusionner la PR (étape 5).
Avant cela, ne colle jamais de clé privée, d'adresse IP ou de mot de passe dans une conversation :
les secrets vont uniquement dans GitHub (étape 4).

---

## 1. DNS, chez le registraire

Dans la zone DNS de `thomas-jourda.fr` :

| Type | Sous-domaine | Cible |
|---|---|---|
| A | (vide, le domaine lui-même) | adresse IPv4 du VPS |
| A | `www` | adresse IPv4 du VPS |

- Supprimer les enregistrements A, AAAA ou CNAME déjà présents sur `@` et `www` s'ils pointent
  vers une page d'attente du registraire.
- Pas d'enregistrement AAAA : le VPS n'a pas d'IPv6.

Vérification (depuis ton PC, après quelques minutes à quelques heures) :

```sh
nslookup thomas-jourda.fr
nslookup www.thomas-jourda.fr
```

Les deux doivent répondre l'adresse du VPS.

## 2. Dossier, journaux et utilisateur de déploiement, sur le VPS

```sh
sudo apt update && sudo apt install -y rsync
command -v rrsync            # doit afficher un chemin, en général /usr/bin/rrsync

sudo mkdir -p /var/www/thomas-jourda.fr /var/log/nginx/thomas-jourda
sudo adduser --system --group --shell /bin/sh --home /home/deploy-portfolio deploy-portfolio
sudo chown deploy-portfolio:deploy-portfolio /var/www/thomas-jourda.fr
sudo chmod 755 /var/www/thomas-jourda.fr
```

**Clé SSH dédiée**, à créer sur ton PC (pas sur le VPS), sans phrase de passe :

```sh
ssh-keygen -t ed25519 -N "" -C "github-actions portfolio" -f portfolio-deploy
```

Cela crée `portfolio-deploy` (clé privée, pour GitHub) et `portfolio-deploy.pub` (clé publique, pour le VPS).

Sur le VPS, autoriser cette clé **uniquement** pour copier des fichiers dans le dossier du site
(remplacer `ssh-ed25519 AAAA…` par le contenu de `portfolio-deploy.pub`) :

```sh
sudo install -d -m 700 -o deploy-portfolio -g deploy-portfolio /home/deploy-portfolio/.ssh
echo 'command="/usr/bin/rrsync -wo /var/www/thomas-jourda.fr",restrict ssh-ed25519 AAAA… github-actions portfolio' \
  | sudo tee /home/deploy-portfolio/.ssh/authorized_keys >/dev/null
sudo chown deploy-portfolio:deploy-portfolio /home/deploy-portfolio/.ssh/authorized_keys
sudo chmod 600 /home/deploy-portfolio/.ssh/authorized_keys
```

- `rrsync -wo` : cette clé ne peut qu'écrire dans `/var/www/thomas-jourda.fr`, sans shell ni accès au reste du serveur.
- Si `command -v rrsync` a affiché un autre chemin, l'utiliser à la place de `/usr/bin/rrsync`.
- Si `/etc/ssh/sshd_config` contient une ligne `AllowUsers` ou `AllowGroups`, y ajouter `deploy-portfolio`,
  puis `sudo systemctl reload ssh`.

## 3. Nginx et HTTPS, sur le VPS

Les fichiers de configuration sont dans ce dépôt (`deploy/nginx/` et `deploy/logrotate/`) :

```sh
BRANCHE=main   # avant la fusion de la PR : claude/github-portfolio-thomas-jfyuqo
BASE=https://raw.githubusercontent.com/Thomas642/Portfolio/$BRANCHE/deploy
sudo curl -fsSLo /etc/nginx/sites-available/thomas-jourda.fr "$BASE/nginx/thomas-jourda.fr.conf"
sudo curl -fsSLo /etc/logrotate.d/thomas-jourda "$BASE/logrotate/thomas-jourda"
sudo ln -s /etc/nginx/sites-available/thomas-jourda.fr /etc/nginx/sites-enabled/thomas-jourda.fr
sudo nginx -t && sudo systemctl reload nginx
```

`nginx -t` doit répondre « syntax is ok » et « test is successful ». Le site déjà en place sur
l'autre domaine n'est pas modifié : ce fichier ne concerne que `thomas-jourda.fr` et `www.thomas-jourda.fr`.

Certificat HTTPS (gratuit, renouvelé automatiquement par Certbot) :

```sh
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d thomas-jourda.fr -d www.thomas-jourda.fr
```

Certbot ajoute lui-même les lignes HTTPS et la redirection HTTP → HTTPS dans le fichier du site.
Si le pare-feu `ufw` est actif, les ports 80 et 443 doivent être ouverts (`sudo ufw status`) ;
c'est déjà le cas si l'autre site est en HTTPS.

Une fois `https://thomas-jourda.fr` vérifié (après l'étape 5), activer HSTS : dans
`/etc/nginx/sites-available/thomas-jourda.fr`, retirer le `#` devant la ligne `Strict-Transport-Security`,
puis `sudo nginx -t && sudo systemctl reload nginx`.

## 4. Secrets GitHub

Dépôt `Thomas642/Portfolio` > **Settings** > **Secrets and variables** > **Actions** > **New repository secret** :

| Secret | Valeur |
|---|---|
| `DEPLOY_HOST` | adresse IPv4 du VPS |
| `DEPLOY_USER` | `deploy-portfolio` |
| `DEPLOY_PORT` | port SSH du VPS, seulement s'il n'est pas 22 |
| `DEPLOY_KEY` | contenu complet du fichier `portfolio-deploy` (clé privée, lignes BEGIN/END comprises) |
| `DEPLOY_KNOWN_HOSTS` | résultat de `ssh-keyscan -t ed25519 -p PORT ADRESSE_DU_VPS` lancé depuis ton PC |

Pour être sûr que `DEPLOY_KNOWN_HOSTS` est bien la clé de ton serveur, compare l'empreinte :
`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` sur le VPS doit afficher la même empreinte que
`ssh-keygen -lf known_hosts_test`, où `known_hosts_test` contient la ligne obtenue par `ssh-keyscan`.

Ensuite, supprime la clé privée `portfolio-deploy` de ton PC (elle n'est utile qu'à GitHub).

## 5. Fusion de la PR, premier déploiement

À la fusion, le workflow « Vérification et déploiement du site » lance les vérifications, copie le site
sur le VPS puis vérifie que `https://thomas-jourda.fr/` et `https://thomas-jourda.fr/en/` répondent.
Pour relancer un déploiement à la main : onglet **Actions** > ce workflow > **Run workflow**.

## 6. Ancienne adresse GitHub Pages

Pour que `thomas642.github.io/Portfolio/…` redirige vers les mêmes pages sur `thomas-jourda.fr` :

1. **Settings** > **Pages** > **Build and deployment** > **Source** : choisir **GitHub Actions**.
2. **Settings** > **Secrets and variables** > **Actions** > onglet **Variables** > **New repository variable** :
   `PAGES_REDIRECT` = `true`.
3. **Actions** > « Vérification et déploiement du site » > **Run workflow**.

## Ce qui est en place

- `deploy/nginx/thomas-jourda.fr.conf` : redirection `www` → domaine principal, en-têtes de sécurité
  (CSP sans service tiers, `nosniff`, `Referrer-Policy`, interdiction d'affichage dans un cadre),
  compression, cache long pour CSS/JS (versionnés par `?v=`), page 404, fichiers cachés bloqués.
- Journal d'accès avec adresse IP tronquée (dernier nombre remplacé par 0), dans `/var/log/nginx/thomas-jourda/`.
- `deploy/logrotate/thomas-jourda` : journaux conservés 14 jours, comme l'indiquent les mentions légales.
  Si tu changes cette durée, mets à jour `mentions-legales.html` et `en/legal.html`.
