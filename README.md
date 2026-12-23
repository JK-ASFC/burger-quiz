# Burger Quiz

Animation de quiz sur ordinateur ou télévision, inspirée de l'émission Burger Quiz. Usage privé et non commercial.

- `index.html` : accueil, `burgerquizz.html` + `fonctions.js` : le jeu
- `admin.html` + `admin-plus.js` : préparation des parties
- `buzzer.html` : buzzer des candidats, `regie.html` : télécommande du meneur, `telephones.js` + `direct.js` : liaison avec l'écran (Supabase Realtime, rien n'est stocké)
- `equipes.js` : équipes (deux à seize, noms de sauces), `sons.js` : sons fabriqués par le navigateur, `ecran.js` : habillage de l'écran, `pubs.js` : fausses publicités
- `scores.html` : classement sur un second écran. `nuggets.js` : images mystères et blind tests, `airs.js` : airs du domaine public joués par le navigateur, `extras.js` : titres secrets et filtre de la discussion
- `admin-outils.js` et `invites.js` : annulation, corbeille, vérifications, sauvegarde automatique, questions sur les invités
- `carnet.html` : répétition et idées de questions sur le téléphone du meneur, reliées à l'administration ouverte
- `imprimer.html` : cartes et décorations
- `sw.js` : jeu disponible sans internet. Ajoutez-y tout nouveau fichier du jeu, et changez `CACHE` si une image ou une vidéo existante est remplacée
- `fiche.html` : réponses pour l'animateur, à imprimer
- `banque/*.txt` : les exemples, 200 au moins par épreuve
- `supabase/schema.sql` : tables et droits d'accès

## Modifier la banque

Une ligne de `banque/*.txt` commence par `(grands) ` quand elle ne convient pas en colo. `banque/colo/` n'apparaît qu'en mode Colo, `banque/adultes/` qu'en mode Adultes.

Éditez les fichiers de `banque/`, puis lancez `node scripts/build-banque.mjs`. Le script refuse les lignes mal formées, les doublons et les catégories de moins de 200 exemples. Pour refaire les images : `npm i flag-icons @twemoji/svg world-atlas topojson-client d3-geo`, puis `node scripts/build-images.mjs`.

## Liaison avec les téléphones

L'écran parle à tous les téléphones sur un canal, et à chacun sur une ligne privée. L'offre gratuite de Supabase accepte 200 connexions et 100 messages par seconde, reçus compris : l'état du jeu est donc espacé, et une partie est limitée à 90 téléphones.

## Essayer en local

`python -m http.server 8000`, puis http://localhost:8000.

## Base de données

La clé de `config.js` est une clé publiable : la lecture publique se limite aux parties publiées, et l'écriture aux comptes de `bq_admins`. Un compte devient administrateur avec un code à usage unique, dont seule l'empreinte est stockée. Pour en créer un, dans l'éditeur SQL de Supabase :

```sql
insert into bq_private.invitations (code_hash)
values (encode(extensions.digest(upper('VOTRE-CODE-LONG'), 'sha256'), 'hex'));
```

## Crédits

Conception : JK. Emojis : [Twemoji](https://github.com/jdecked/twemoji), CC BY 4.0. Drapeaux : [flag-icons](https://github.com/lipis/flag-icons), MIT. Contours de pays : Natural Earth, domaine public. Client Supabase et [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) : MIT.
