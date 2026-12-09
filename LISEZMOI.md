# Journal de trading — guide d'installation (GitHub Pages + Supabase)

Application installable (PWA) : tu l'ouvres comme une vraie app sur ton **PC** et ton **téléphone**, avec les **mêmes trades et captures** partout. Tout est exprimé en R. Elle fonctionne aussi **hors ligne** : un trade saisi sans réseau se synchronise dès que la connexion revient.

Comment ça marche :
- **GitHub Pages** héberge l'application (gratuit, avec historique des versions).
- **Supabase** stocke tes trades et tes captures (gratuit, protégé par ton compte).

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html`, `styles.css`, `js/` | L'application |
| `config.js` | Adresse et clé Supabase (à remplir à l'étape 1) |
| `supabase-setup.sql` | Script à exécuter une fois dans Supabase |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installation + mode hors ligne |
| `outils/` | Tests et serveur local (facultatif, tu peux ne pas l'envoyer) |

---

## Étape 1 — Créer la base Supabase (≈ 5 min)

1. Sur <https://supabase.com>, crée un compte puis un projet (**New project**, région en Europe).
2. Menu **SQL Editor** → **New query** → colle tout le contenu de `supabase-setup.sql` → **Run**. Réponse attendue : « Success ».
3. Menu **Authentication → Sign In / Providers → Email** : désactive **Confirm email**, puis **Save**.
4. Récupère les deux informations de connexion :
   - **Adresse du projet** : `https://xxxx.supabase.co` (sans `/rest/v1/` à la fin). Elle est visible dans **Integrations → Data API** ou dans **Project Settings → General**.
   - **Clé publique** : **Project Settings → API Keys**.
     - Onglet *Publishable and secret API keys* : copie la clé **Publishable** (`sb_publishable_…`).
     - Ou onglet *Legacy* : copie la clé **anon public** (`eyJ…`).
   - ⚠️ Ne copie **jamais** la clé *secret* ni *service_role*.
5. Ouvre `config.js` (clic droit → Ouvrir avec le Bloc-notes), colle les deux valeurs entre les guillemets et **enregistre** :
   ```js
   supabaseUrl: 'https://xxxx.supabase.co',
   supabaseKey: 'sb_publishable_…',
   ```
   Ces deux valeurs sont faites pour être publiques : tes données restent protégées par ton compte. Avec elles dans `config.js`, ni toi ni tes amis n'aurez rien à saisir dans l'application.

## Étape 2 — Mettre l'application en ligne avec GitHub Pages (≈ 5 min)

1. Crée un compte sur <https://github.com> si besoin.
2. Clique sur **+** (en haut à droite) → **New repository**.
   - Nom : `journal`
   - Visibilité : **Public** (obligatoire pour GitHub Pages gratuit ; le code est visible, jamais tes trades).
   - Clique sur **Create repository**.
3. Sur la page du dépôt vide, clique sur **uploading an existing file**.
4. Ouvre le dossier `journal-trading` sur ton PC, sélectionne **tout son contenu** (`index.html`, `config.js`, `js`, `icons`, etc.) et glisse-le dans la page.
   - ⚠️ `index.html` doit se retrouver **à la racine** du dépôt, pas dans un sous-dossier `journal-trading/`.
   - Vérifie que `config.js` est bien celui que tu as rempli.
5. En bas, clique sur **Commit changes**.
6. Va dans **Settings → Pages**. Sous **Build and deployment → Branch**, choisis `main` et `/ (root)`, puis **Save**.
7. Attends 1 à 2 minutes et recharge la page : ton adresse apparaît en haut :
   `https://TON-PSEUDO.github.io/journal/`

**Mettre à jour plus tard** : dans le dépôt, **Add file → Upload files**, renvoie les fichiers modifiés (ils remplacent les anciens) et fais **Commit changes**. Le site se met à jour en 1 à 2 minutes. Pour voir la nouvelle version sur le téléphone, ferme et rouvre l'application (au besoin deux fois).

## Étape 3 — Créer ton compte et installer

1. Ouvre ton adresse GitHub Pages sur le PC → **Configuration → Synchronisation** → e-mail + mot de passe → **Créer mon compte**.
2. Sur le téléphone, ouvre la même adresse → **Se connecter** avec les mêmes identifiants.
3. Installe l'application :
   - **iPhone** : Safari → bouton Partager → **Sur l'écran d'accueil**.
   - **Android** : Chrome → menu ⋮ → **Installer l'application**.
   - **PC** : Chrome ou Edge → icône « Installer » dans la barre d'adresse.
4. Si tu **n'ouvres pas** l'application à des amis : Supabase → **Authentication → Sign In / Providers** → désactive **Allow new users to sign up**, pour que personne d'autre ne puisse s'inscrire.

---

## Ouvrir l'application à des amis

- Chacun crée son propre compte depuis la page Configuration → Synchronisation. Chaque compte ne voit **que ses propres trades**, avec ses propres actifs et confluences.
- Laisse **Allow new users to sign up** activé le temps qu'ils s'inscrivent, puis désactive-le. Tu peux aussi les créer toi-même dans Supabase : **Authentication → Users → Add user**.
- En tant que propriétaire du projet Supabase, tu peux techniquement voir les données dans le tableau de bord : préviens-les.
- Les limites gratuites (500 Mo de base, 1 Go de captures) sont partagées entre tous les comptes.
- Un projet Supabase gratuit se met en pause après environ une semaine sans activité. Il se relance en un clic depuis le tableau de bord, sans perte de données.

## Récupérer les données de l'ancienne version

Dans l'ancienne application : **Configuration → sauvegarde** → copie le texte JSON. Dans la nouvelle : **Configuration → Restaurer** → colle → **Restaurer**. Les captures de l'ancienne version ne sont pas incluses (elles étaient propres à ce navigateur).

## Tester sur ton PC sans mise en ligne

Clic droit sur `outils/serveur-local.ps1` → **Exécuter avec PowerShell**, puis ouvre <http://localhost:8080>. Le téléphone ne peut pas s'y connecter : c'est juste pour tester.

## Fonctionnement de la synchronisation

- Chaque trade est enregistré d'abord sur l'appareil, puis envoyé au cloud. En cas de modification sur deux appareils, la version la plus récente d'un trade gagne.
- Les captures (JPEG réduit à 1600 px) sont stockées dans un dossier privé, visibles uniquement avec ton compte.
- L'application se resynchronise à l'ouverture, toutes les minutes, et à chaque modification.

## En cas de problème

| Symptôme | Solution |
|---|---|
| Page blanche / 404 sur GitHub Pages | `index.html` n'est pas à la racine du dépôt, ou Pages n'est pas encore activé (Settings → Pages). |
| « Impossible de joindre Supabase » | Adresse du projet incorrecte (pas de `/rest/v1/`, doit commencer par `https://`). |
| « E-mail ou mot de passe incorrect » | Mauvais identifiants, ou « Confirm email » encore activé et l'e-mail non confirmé. |
| Erreur de synchronisation « relation items does not exist » | Le script `supabase-setup.sql` n'a pas été exécuté. |
| Erreur « permission denied for table items » | Les droits d'accès manquent : réexécute `supabase-setup.sql` (il contient les lignes `grant …`), puis clique sur « Synchroniser maintenant ». |
| L'application ne se met pas à jour | Attends 2 minutes après l'envoi sur GitHub, puis ouvre **Configuration → Forcer la mise à jour** (version affichée dans la même carte). Sur ordinateur, `Ctrl + Maj + R` fonctionne aussi. |
