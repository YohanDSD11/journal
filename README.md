# Journal de trading en R

Journal de trading personnel, **100 % en français**, où tout est exprimé en **R** (multiples du risque initial) : aucune taille de lot, aucun capital, aucun frais, aucune devise. Pensé pour la méthode **LIT** (zones d'inducement, IPA, supports et résistances) et pour un usage **PC + téléphone**.

**Application en ligne :** <https://yohandsd11.github.io/journal/> · installable comme une vraie application (PWA).

> État : **v1.3.3** en ligne (point de retour stable `v1.0` conservé dans les *Releases* GitHub). Les évolutions futures sont décrites dans la [feuille de route](#feuille-de-route).

---

## Objectifs

1. Savoir **quelles confluences fonctionnent le mieux**.
2. Mesurer l'effet des **BE** et des **clôtures partielles**, notamment le **R raté** quand le TP serait passé sans toucher le SL initial, et le **potentiel non réalisé** (R maximum atteint).
3. Joindre des **captures d'écran** à chaque trade.
4. Retrouver les mêmes données sur **ordinateur et téléphone**, même hors ligne.

## Fonctionnalités

### Les 6 vues

| Vue | Contenu |
|---|---|
| **Tableau de bord** | R cumulé, courbe (SVG), 10 indicateurs (taux de réussite, profit factor, R moyen, gain moyen, perte moyenne, drawdown maximal en R, meilleur et pire trade, respect du plan, trades ouverts), **filtre de période**, calendrier mensuel des R par jour. |
| **Historique** | Cartes de trades filtrables par actif, résultat (gagnants, perdants, à zéro, ouverts, « BE à vérifier », « BE : R max à renseigner ») et confluences (logique **ET**), avec résumé chiffré de la sélection. Distinction claire entre **décision de mise à BE** et **sortie effective à BE**. Captures agrandissables au clic. Modifier, supprimer (confirmation en deux clics). |
| **Ajouter un trade** | Date, heure, actif, entrée, stop initial, TP, sortie finale, **clôtures partielles multiples**, Break-even (**raison de la mise à BE**, R au moment du BE, issue après BE, commentaire), **R maximum atteint (MFE)** objectif, confluences, captures, notes, case « conforme à mon plan ». Aperçu du calcul en direct. |
| **Analyses** | 4 onglets (**Synthèse**, **LIT & Marchés**, **BE & Partiels**, **Comportement**) + filtre de période : observations automatiques, progression mensuelle et récente, combinaisons de confluences LIT, sessions/killzones, analyse BE par raison et niveau de R, distribution des retournements MFE, matrice objective des clôtures partielles, détecteur de *tilt*/*overtrading*, séries et calibrage du risque Prop Firm. Les lignes de moins de 5 trades sont grisées. |
| **Mes comptes** | Gestion multi-comptes **Prop Firms** (catalogue évolutif avec offres officielles **TraderScale** : *Pro 2.0*, *Speedy*, *Pro*, *Flex*, *Instant Funding*), totalement indépendante du journal en R : saisie manuelle du solde réel total, compteurs TP/SL, payouts bruts (`$`) et **Payout Net (`€`)**, validation d'objectifs et passage de phases avec remise à zéro, archivage des comptes perdus, courbe SVG et grandes règles par offre/phase. |
| **Configuration** | Synchronisation cloud, actifs, confluences, **raisons de mise à BE**, **sessions & killzones (+ décalage horaire)**, sauvegarde/restauration JSON (copier-coller ou fichier), thème, données de démonstration, version et mise à jour forcée, tout effacer. |

Actifs par défaut : XAUUSD, NAS100, GER40, DOWJONES, EURUSD, GBPUSD, USDJPY, BTCUSD. Confluences par défaut : Zone d'inducement, IPA, Support, Résistance. Les deux listes sont modifiables.

> « IPA » est le vocabulaire de l'utilisateur : il n'est ni défini ni réinterprété dans l'application.

### Analyse BE, potentiel objectif & aide à la décision (`v1.2.0`)

Distingue clairement le **résultat réellement encaissé**, la **décision de sécurisation à BE** et le **potentiel maximum observé (MFE)**. Les potentiels et simulations ne sont **jamais** ajoutés au R cumulé, au taux de réussite ni au profit factor.

- **BE sans ambiguïté** : sépare la *raison de la mise à BE* (+ R auquel le BE a été posé) de la *sortie effective* (sorti à 0 R pur, partiel + reste à BE, ou poursuivi au TP/autre).
- **Analyse objective des clôtures partielles (sans biais rétrospectif)** : aucun champ subjectif (« aurais-je dû prendre un partiel ? »). L'application mesure les pics (MFE) sur *tous* les trades comparables et décompose chaque scénario `(25–75 % × +1 à +4 R)` en **R sécurisé sur retournements vs R cédé sur les gagnants**, avec alertes de taille d'échantillon (`< 15`, `15–29`, `≥ 30`) et détection de concentration sur 1–2 trades.
- **Aide à la décision automatique** : combinaisons de confluences LIT, sessions/killzones avec décalage horaire, progression mensuelle et sur les 20 derniers trades, détecteur automatique de *tilt*/*overtrading* (rang du jour, après séries de pertes, reprise ≤ 30 min, après gros gain), séries & calibrage du % de risque Prop Firm, et observations chiffrées automatiques.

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
| R réalisé | Somme pondérée des partiels (`% de la position initiale × R au prix du partiel`) + volume restant × R à la sortie finale (plafonné à 100 % cumulés). L'interface distingue toujours **R théorique du TP initial (100 %)**, **R réellement réalisé** et **R potentiel restant**. |
| Résultat | Gagnant au-dessus de +0,005 R, perdant en dessous de −0,005 R, à zéro sinon. |
| Taux de réussite | Gagnants ÷ tous les trades clôturés. |
| Profit factor | Somme des R gagnants ÷ somme des R perdants en valeur absolue. |
| Drawdown maximal | Plus grande baisse de la courbe de R cumulé depuis son plus haut. |
| Respect du plan | Trades « conformes » ÷ trades dont la conformité est renseignée. |

**Analyse BE** (trade avec `SL déplacé à BE`) — sépare clairement la **mise à BE**, le **toucher effectif du BE** et l'**issue finale** (`TP`, `BE`, `SL` ou autre clôture). La question complémentaire (*à vérifier*, *TP serait passé*, *SL initial aurait été touché*, *indéterminé*) ne s'applique qu'aux trades effectivement revenus toucher leur BE (et reste masquée si le TP est atteint sans toucher le BE ou si le trade est clôturé autrement).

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
| `localStorage` clé `jt:v2` | Trades, actifs, confluences, raisons de BE, sessions (l'ancienne clé `jt:v1` est migrée). |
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
| `be`, `bo`, `beR`, `mo`, `an` | BE oui/non ; après le BE (`v` / `tp` / `sl` / `i`) ; R de pose du BE ; raison de mise à BE ; commentaire |
| `c` | Confluences |
| `pl` | Conforme au plan (`true`, `false` ou `null`) |
| `im` | Identifiants des captures |
| `nt` | Notes |
| `mfe` | Potentiel objectif : R maximum atteint avant la sortie |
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
│   ├── calc.js             Moteur de calcul (R, statistiques, BE, potentiel)
│   ├── analytics.js        Analyses avancées (matrice partiels, tilt, LIT, sessions, risque, constats)
│   ├── firms.js            Catalogue des Prop Firms (TraderScale, extensible à FTMO…)
│   ├── accounts.js         Moteur comptes Prop Firms (soldes, TP/SL, payouts, phases, drawdowns)
│   ├── accounts_ui.js      Interface de la rubrique « Mes comptes »
│   ├── store.js            Données locales, migration, images
│   ├── sync.js             Authentification et synchronisation Supabase
│   ├── demo.js             Données de démonstration
│   └── app.js              Interface générale et navigation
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
| 1 | R manqués, refonte BE, analyseur objectif de partiels, progression, tilt, LIT, sessions, risque prop firm et constats auto (`v1.2.0`) | ✅ En ligne |
| 2 | Rubrique « Mes comptes » Prop Firms : catalogue TraderScale, solde manuel, TP/SL, payouts brut/net €, phases, règles (`v1.3.1`) | ✅ En ligne |
| 3 | Ajout d'autres Prop Firms (FTMO…) dans `js/firms.js` | 💡 Architecture prête |
| 4 | Import de l'historique MT5 par fichier (sans programme dans le terminal) | 💡 À étudier (demande un export d'historique réel) |
| 5 | Synchronisation automatique MT5 (EA MQL5 → Supabase) | ⛔ **Suspendue** : voir [`docs/conformite-traderscale.md`](docs/conformite-traderscale.md) |
| 6 | Prix en temps réel via le broker (même EA) | ⛔ **Suspendue** pour la même raison |
| 7 | Prix en temps réel via un fournisseur externe (affichage seul, sans lien avec le compte) | 💡 Possible, prix différents de ceux du broker |

Autres pistes : multi-comptes, tags d'erreurs/émotions, note A+/B/C, MAE, revue hebdomadaire, export CSV/PDF.

## Limites connues

- Les données d'un compte sont dans Supabase ; la sauvegarde texte **n'inclut pas les images**.
- Pas de renommage des confluences ni des actifs, pas de pagination (tout l'historique est rendu), pas de saisie directe en R, pas de multi-comptes.
- « Le plus récent gagne » : deux modifications simultanées du **même** trade sur deux appareils hors ligne ne sont pas fusionnées.
- Un projet Supabase gratuit se met en pause après environ une semaine sans activité (réveil en un clic, sans perte).
- Aucune licence n'est définie pour l'instant : projet personnel.
