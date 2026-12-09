# Journal de trading en R

Journal de trading personnel, **100 % en français**, où tout est exprimé en **R** (multiples du risque initial) : aucune taille de lot, aucun capital, aucun frais, aucune devise. Pensé pour la méthode **LIT** (zones d'inducement, IPA, supports et résistances) et pour un usage **PC + téléphone**.

**Application en ligne :** <https://yohandsd11.github.io/journal/> · installable comme une vraie application (PWA).

> État : **v1.0** stable (étiquette Git `v1.0`) + évolution « Potentiel non réalisé » en ligne. Les évolutions suivantes sont décrites dans la [feuille de route](#feuille-de-route).

---

## Objectifs

1. Savoir **quelles confluences fonctionnent le mieux**.
2. Mesurer l'effet des **BE** et des **clôtures partielles**, notamment le **R raté** quand le TP serait passé sans toucher le SL initial, et le **potentiel non réalisé** (R maximum atteint).
3. Joindre des **captures d'écran** à chaque trade.
4. Retrouver les mêmes données sur **ordinateur et téléphone**, même hors ligne.

## Fonctionnalités

### Les 5 vues

| Vue | Contenu |
|---|---|
| **Tableau de bord** | R cumulé, courbe (SVG), 10 indicateurs (taux de réussite, profit factor, R moyen, gain moyen, perte moyenne, drawdown maximal en R, meilleur et pire trade, respect du plan, trades ouverts), calendrier mensuel des R par jour. |
| **Historique** | Cartes de trades filtrables par actif, résultat (gagnants, perdants, à zéro, ouverts, « BE à vérifier », « BE : R max à renseigner ») et confluences (logique **ET**), avec résumé chiffré de la sélection. Captures agrandissables au clic. Modifier, supprimer (confirmation en deux clics). |
| **Ajouter un trade** | Date, heure, actif, entrée, stop initial, TP, sortie finale, **clôtures partielles multiples**, BE, confluences, captures, notes, case « conforme à mon plan », section **Potentiel non réalisé**. Aperçu du calcul en direct. |
| **Analyses** | Tableaux (triables) par confluence, par actif, par jour de la semaine, par heure ; bilan des BE ; **potentiel non réalisé** et **simulateur de clôture partielle** ; comparaisons avec/sans BE, avec/sans partiel, conforme/hors plan. Les lignes de moins de 5 trades sont grisées. |
| **Configuration** | Synchronisation cloud, actifs, confluences, motifs de BE, sauvegarde/restauration JSON (copier-coller ou fichier), thème, données de démonstration, tout effacer. |

Actifs par défaut : XAUUSD, NAS100, GER40, DOWJONES, EURUSD, GBPUSD, USDJPY, BTCUSD. Confluences par défaut : Zone d'inducement, IPA, Support, Résistance. Les deux listes sont modifiables.

> « IPA » est le vocabulaire de l'utilisateur : il n'est ni défini ni réinterprété dans l'application.

### Potentiel non réalisé (nouveau)

Distingue le **résultat réellement encaissé** du **potentiel observé**. Le potentiel n'est **jamais** ajouté au R cumulé, au taux de réussite ni au profit factor.

- Champs : R maximum atteint avant la sortie (MFE), R que l'on aurait pu encaisser, motif du BE (liste modifiable), partiel préférable (oui/non), commentaire d'analyse.
- Analyses : somme du potentiel au pic (dont trades BE), tableau « jusqu'où le prix est-il allé ? » (seuils +1 R à +5 R, avec ceux finis à 0 R ou moins), **simulateur** « et si j'avais clôturé X % à +k R ? ».
- Limites du simulateur : le reste de la position est supposé finir comme le trade réel ; les trades ayant déjà un vrai partiel sont exclus ; sous 30 trades, l'application avertit que l'échantillon est trop faible.

### Application installable et synchronisée

- **PWA** : installation sur l'écran d'accueil (iPhone, Android, ordinateur), mode **hors ligne**.
- **Synchronisation Supabase** entre appareils (trades, configuration, captures), avec compte e-mail + mot de passe.
- Interface mobile : barre d'onglets en bas ; champs adaptés au tactile.
- Design repris d'une maquette : crème `#f1eeeb`, taupe `#74655c`, titres **Anton** en majuscules, script **Pinyon Script**, texte **Montserrat**, cartes arrondies ; vert `#cdeccf` pour les gains, corail `#ffc4b5` pour les pertes. Deux thèmes : *taupe* (défaut) et *clair*.

---

## Règles de calcul

| Notion | Règle |
|---|---|
| Sens | Déduit de l'entrée par rapport au stop (entrée au-dessus du stop = long). |
| R d'un prix | `(prix − entrée) × sens ÷ |entrée − stop|` |
| Trade clôturé | Une sortie finale est renseignée **ou** les partiels totalisent 100 %. |
| R réalisé | Somme des partiels (`% de la position × R au prix du partiel`) + reste de la position × R à la sortie finale. |
| Résultat | Gagnant au-dessus de +0,005 R, perdant en dessous de −0,005 R, à zéro sinon. |
| Taux de réussite | Gagnants ÷ tous les trades clôturés. |
| Profit factor | Somme des R gagnants ÷ somme des R perdants en valeur absolue. |
| Drawdown maximal | Plus grande baisse de la courbe de R cumulé depuis son plus haut. |
| Respect du plan | Trades « conformes » ÷ trades dont la conformité est renseignée. |

**Analyse BE** (trade avec BE) — le champ « après le BE » prend 4 valeurs : *à vérifier*, *TP serait passé*, *SL initial aurait été touché*, *indéterminé*.

- *TP serait passé* : `R raté = (partiels + reste × R du TP) − R réalisé` (le TP est alors obligatoire).
- *SL aurait été touché* : `R sauvé = R réalisé − (partiels − reste)`.
- **Bilan = R sauvé − R raté.** Les trades « à vérifier » ou « indéterminé » sont exclus.

**Potentiel non réalisé** : `manqué = R max − max(R réalisé, 0)` (une perte ne compte pas comme du potentiel manqué).

Ces règles sont couvertes par des tests automatiques (voir [Tests](#tests)).

---

## Architecture

```mermaid
flowchart LR
  subgraph Appareil["Appareil (PC ou téléphone)"]
    UI["Interface (HTML/CSS/JS sans framework)"]
    LS[("localStorage : données")]
    IDB[("IndexedDB : captures")]
    SW["Service worker (hors ligne)"]
    UI --- LS
    UI --- IDB
    UI --- SW
  end
  GH["GitHub Pages (hébergement statique)"] --> UI
  UI -- "HTTPS : Auth + REST + Storage" --> SB[("Supabase : table items + bucket captures")]
```

- **Aucun serveur à maintenir** : l'application est statique (GitHub Pages) ; le cloud est Supabase (offre gratuite).
- **Aucune dépendance** ni étape de build : HTML, CSS et JavaScript « à la main ». Seules les polices viennent de Google Fonts.
- **Hors ligne d'abord** : tout s'enregistre localement, puis se synchronise dès que possible.

### Stockage

| Où | Quoi |
|---|---|
| `localStorage` clé `jt:v2` | Trades, actifs, confluences, motifs (l'ancienne clé `jt:v1` est migrée). |
| `localStorage` clé `jt:set` | Réglages de l'appareil : thème, connexion Supabase, session, file de suppressions d'images. |
| IndexedDB `jt-img` | Captures en JPEG réduit à 1600 px (cache local). |
| Supabase table `items` | Une ligne par trade (`kind = 'trade'`) + une ligne de configuration (`kind = 'config'`). |
| Supabase Storage `captures` | `captures/<id-utilisateur>/<id-image>.jpg` (dossier privé). |

### Modèle d'un trade

| Champ | Sens |
|---|---|
| `id` | Identifiant unique |
| `d`, `h` | Date (`AAAA-MM-JJ`) et heure (`HH:MM`) |
| `s` | Actif |
| `en`, `st`, `tp`, `ex` | Entrée, stop initial, TP, sortie finale |
| `pt` | Clôtures partielles `[{ p: % de la position, x: prix }]` |
| `be`, `bo` | BE oui/non ; après le BE : `v` à vérifier, `tp` TP serait passé, `sl` SL aurait été touché, `i` indéterminé |
| `c` | Confluences |
| `pl` | Conforme au plan (`true`, `false` ou `null`) |
| `im` | Identifiants des captures |
| `nt` | Notes |
| `mfe`, `rp`, `mo`, `pp`, `an` | Potentiel : R max atteint, R encaissable estimé, motif du BE, partiel préférable (`oui`/`non`), analyse |
| `demo`, `ua` | Trade de démonstration ; date de dernière modification (ms) |

### Synchronisation

- Chaque trade est un enregistrement indépendant : en cas de modification sur deux appareils, **la version la plus récente gagne** (comparaison de `ua`). Les suppressions sont propagées par des « pierres tombales ».
- Déclencheurs : ouverture, retour au premier plan, retour du réseau, une seconde et demie après chaque modification, et toutes les minutes.
- Seules les différences sont téléchargées (comparaison de listes légères, puis récupération ciblée).
- Les captures sont envoyées dans un dossier privé et téléchargées à la demande.

### Sécurité

- La **clé publique Supabase** (`sb_publishable_…` ou `anon`) présente dans `config.js` est faite pour être publique. Les données sont protégées par la **sécurité au niveau des lignes** (RLS) : chaque compte ne voit que ses propres lignes et ses propres captures (voir [`supabase-setup.sql`](supabase-setup.sql)).
- **Ne jamais** mettre la clé `secret` / `service_role`, ni un mot de passe de trading, dans ce dépôt ou dans le navigateur.
- Le propriétaire du projet Supabase peut techniquement lire les données depuis son tableau de bord.

---

## Installation

Le guide pas à pas (Supabase, GitHub Pages, création du compte, installation sur téléphone, ouverture à des amis, dépannage) est dans **[LISEZMOI.md](LISEZMOI.md)**.

En bref :

1. Créer un projet Supabase gratuit, exécuter `supabase-setup.sql`, désactiver « Confirm email ».
2. Renseigner l'adresse et la clé publique dans `config.js`.
3. Publier ce dépôt avec GitHub Pages (`main`, racine).
4. Ouvrir l'adresse, créer le compte, installer l'application.

> Sans configuration Supabase, l'application fonctionne **en local seulement** (données dans l'appareil).

## Développement

```text
journal-trading/
├── index.html              Page unique
├── styles.css              Design (thèmes taupe / clair, responsive)
├── config.js               Adresse + clé publique Supabase
├── manifest.webmanifest    Installation (PWA)
├── sw.js                   Service worker (hors ligne)
├── supabase-setup.sql      Table, droits, règles de sécurité, bucket
├── icons/                  Icônes de l'application
├── js/
│   ├── calc.js             Moteur de calcul (R, statistiques, BE, potentiel, simulateur)
│   ├── store.js            Données locales, migration, images
│   ├── sync.js             Authentification et synchronisation Supabase
│   ├── demo.js             Données de démonstration
│   └── app.js              Interface et 5 vues
├── docs/                   Audit de faisabilité, conformité prop firm
└── outils/                 Tests et scripts
```

- **Tester en local** : `outils/serveur-local.ps1` (clic droit → Exécuter avec PowerShell), puis <http://localhost:8080>.
- **Publier** : renvoyer les fichiers modifiés sur la branche `main` (interface web de GitHub, ou `outils/envoyer-sur-github.ps1` avec la ligne de commande GitHub `gh` connectée).
- **Régénérer les icônes** : `outils/generer-icones.ps1`.

### Tests

`outils/test-calc.html` vérifie le moteur de calcul : sens, R, partiels, BE (R raté / R sauvé), statistiques, drawdown, potentiel, simulateur. Ouvrir le fichier dans un navigateur (via le serveur local) : la dernière ligne indique `TOUS LES TESTS PASSENT`.

Les parcours de l'interface (navigation, ajout, filtres, analyses, configuration, mobile) ont été vérifiés dans un navigateur ; l'envoi de captures et la synchronisation PC ↔ téléphone ont été validés en usage réel.

---

## Feuille de route

Détail dans [`docs/audit-evolutions.md`](docs/audit-evolutions.md).

| # | Évolution | Statut |
|---|---|---|
| 1 | R manqués et potentiel non réalisé (MFE, motifs, simulateur de partiels) | ✅ En ligne |
| 2 | Import de l'historique MT5 par fichier (sans programme dans le terminal) | 💡 À étudier (demande un export d'historique réel) |
| 3 | Synchronisation automatique MT5 (EA MQL5 → Supabase) | ⛔ **Suspendue** : voir [`docs/conformite-traderscale.md`](docs/conformite-traderscale.md) |
| 4 | Prix en temps réel via le broker (même EA) | ⛔ **Suspendue** pour la même raison |
| 5 | Prix en temps réel via un fournisseur externe (affichage seul, sans lien avec le compte) | 💡 Possible, prix différents de ceux du broker |

Autres pistes : multi-comptes et règles de prop firm, analyses avancées (sessions et killzones, séries, MAE/MFE), export CSV/PDF, import broker.

## Limites connues

- Les données d'un compte sont dans Supabase ; la sauvegarde texte **n'inclut pas les images**.
- Pas de renommage des confluences ni des actifs, pas de pagination (tout l'historique est rendu), pas de saisie directe en R, pas de multi-comptes.
- « Le plus récent gagne » : deux modifications simultanées du **même** trade sur deux appareils hors ligne ne sont pas fusionnées.
- Un projet Supabase gratuit se met en pause après environ une semaine sans activité (réveil en un clic, sans perte).
- Aucune licence n'est définie pour l'instant : projet personnel.
