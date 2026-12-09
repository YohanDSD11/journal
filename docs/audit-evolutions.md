> [!WARNING]
> **Mise à jour du 2026-12-09 :** les règles TraderScale interdisent les EA/scripts sur les comptes sans approbation écrite du support. Les parties 2 (synchro MT5 automatique) et 3 (prix du broker via MT5) de cet audit sont donc **suspendues** : voir [conformite-traderscale.md](conformite-traderscale.md).

# Audit de faisabilité — évolutions du journal de trading

> [!NOTE]
> Analyse uniquement : **aucune modification du code de l'application** n'a été faite pour ces évolutions. Les ordres de grandeur de prix (VPS, fournisseurs de données) sont à revérifier au moment de décider : ils changent souvent.

## 0. Verdict en une page

| Évolution | Faisable ? | Infrastructure en plus | Effort |
|---|---|---|---|
| 1. R manqués / potentiel (MFE) | **Oui, tout de suite** | Aucune | Faible |
| 2. Synchro MT5 (trades, SL/TP, BE, partiels, historique) | **Oui** | Un terminal MT5 allumé en continu (PC ou VPS) + une petite fonction Supabase | Moyen à élevé |
| 3. Prix en temps réel | **Oui** (prix de *ton* broker via MT5 ; sinon fournisseur externe, moins fidèle) | Même terminal MT5 que pour l'évolution 2 | Faible une fois l'évolution 2 faite |

**GitHub Pages n'est pas un obstacle** : c'est un site statique, et il n'a jamais besoin de parler à MT5. Ce sont MT5 et Supabase qui se parlent, directement. L'application ne fait que lire Supabase, comme aujourd'hui.

**Ma recommandation** : un seul petit programme MQL5 (Expert Advisor, « EA ») qui tourne dans MT5 et envoie à Supabase les trades **et** les prix. Ça couvre les évolutions 2 et 3 d'un coup.

---

## 1. R manqués / potentiel non réalisé

### Ce qui existe déjà
Le champ « après le BE » (TP serait passé / SL touché…) et le bilan R raté / R sauvé. C'est une réponse binaire, uniquement pour les BE.

### Ce que ta demande ajoute
Une mesure **continue** : jusqu'où le prix est allé *avant* ta sortie (MFE, en R). Combiné au résultat réel, on peut simuler des stratégies de gestion.

### Nouveaux champs par trade (ajouts, rien n'est retiré)
- `mfe` : R maximum atteint avant la sortie.
- `rp` : R que tu estimes avoir pu encaisser (potentiel).
- `motif` : motif de la sortie en BE (liste modifiable : peur, news, structure, plan…).
- `pp` : une clôture partielle aurait-elle été préférable (oui / non / ?).
- `an` : analyse complémentaire (en plus des notes actuelles).

### Règle fondamentale (ta consigne)
**Le potentiel n'entre jamais dans le R cumulé, ni dans le taux de réussite, ni dans le profit factor.** Il vit dans sa propre section « Potentiel » et ses propres colonnes, avec un libellé « non réalisé ».

### Deux notions à ne pas confondre
- **MFE avant sortie** (ton exemple EURUSD : le prix a atteint +3R, puis retour à 0R).
- **Évolution après sortie** (déjà couverte par « TP serait passé »).

### Simulateur de stratégies (répond à tes questions)
Avec le MFE de *tous* les trades (pas seulement les BE), on peut calculer pour une règle donnée « partiel de X % à +kR » ce qu'aurait été le R total :

- tableau « Partiel à +1R / +1,5R / +2R / +3R » : R total, R moyen, drawdown, comparé à ta gestion réelle ;
- distribution : combien de trades sont montés à +1R, +2R, +3R ou plus avant de revenir au BE.

> [!IMPORTANT]
> Limites honnêtes de la simulation : elle suppose que le reste de la position se serait terminé comme il s'est réellement terminé ; elle ne prévoit pas ton comportement (tu aurais peut-être géré autrement) ; et en dessous d'environ 30 à 50 trades par scénario, les conclusions sont fragiles (surajustement). Je le signalerai dans l'interface (lignes grisées sous le seuil, comme aujourd'hui).

### Remplissage
Au début : saisie manuelle (surtout pour les trades BE). Plus tard : **calcul automatique** du MFE et du MAE (excursion adverse) par l'EA MT5, à partir des bougies M1 entre l'ouverture et la clôture.

**Risque pour l'existant** : très faible. Ajout de champs optionnels dans le trade et d'une section d'analyse. Le calcul du R réalisé n'est pas touché.

---

## 2. Synchronisation automatique MT5

### Ce que MT5 permet réellement

| Besoin | Disponible ? |
|---|---|
| Actif, sens, heure et prix d'ouverture, identifiant de position | Oui |
| SL / TP initiaux | Oui **si posés à l'ouverture** (sinon « SL initial » ambigu, voir règle plus bas) |
| Historique d'anciens trades | Oui (deals + ordres) |
| Clôtures partielles | Oui (sorties dont le volume est inférieur à la position) |
| Clôture finale et résultat | Oui |
| **Modifications successives de SL/TP** | **Seulement en direct** : MT5 ne les conserve pas dans l'historique. Un EA allumé les capte à partir de son installation, pas pour les anciens trades |
| Détection du BE | Oui en direct (SL déplacé à l'entrée). Pour les anciens trades : seulement une estimation (sortie ≈ entrée) |
| Heure | Heure du *serveur du broker* (souvent GMT+2/+3 avec changement d'heure) : conversion à prévoir |

### Solutions comparées

| | **A. EA MQL5 (recommandé)** | **B. API Python MT5** | **C. Service cloud (MetaApi…)** | **D. Import de fichier** |
|---|---|---|---|---|
| Fonctionnement | Programme *dans* MT5, envoie en HTTPS à Supabase | Script Python sur le PC lit MT5 | Service tiers lit ton compte | Tu exportes l'historique MT5 (rapport) et l'importes |
| Temps réel | Oui, par événements | Oui, mais par interrogation régulière | Oui | Non |
| Suivi SL/TP | Oui | Oui (à intervalle) | Variable | Non |
| Prérequis | Terminal MT5 allumé | Terminal + Python + script allumés (Windows uniquement) | Mot de passe *investor* chez un tiers | Aucun |
| Coût | Gratuit | Gratuit | Offre gratuite limitée, sinon payant (à vérifier) | Gratuit |
| Sécurité | Aucun mot de passe de trading ne sort du terminal | Idem | **Tu confies un accès au compte à un tiers** | Aucun risque |
| Mes réserves | Je ne peux pas compiler ni tester MQL5 ici : **tu devras compiler et tester sur compte démo** | Deux programmes à garder en marche | Dépendance et coût récurrent | Pas d'automatisation |

### Point critique : ton usage sur téléphone
L'application MT5 du téléphone **ne peut pas faire tourner d'EA**. Mais tes ordres passés sur le téléphone sont exécutés chez le broker, et un terminal MT5 connecté au même compte (sur PC allumé ou VPS) les reçoit en direct. Il faut donc **un terminal connecté en permanence** :

- PC allumé en continu : gratuit mais fragile ;
- **VPS Windows** : de l'ordre d'une dizaine d'euros par mois (le VPS MetaQuotes intégré à MT5 coûte environ 15 \$/mois, à vérifier) ; certains brokers en offrent un gratuit selon le dépôt ;
- si le terminal est coupé, l'EA **rattrape au redémarrage** les trades manqués en relisant l'historique : on ne perd donc rien, on perd seulement le suivi minute par minute du SL/TP pendant la coupure.

### Sécurité (ta priorité)
Mots de passe de trading et clés secrètes **n'apparaissent jamais** dans le code public GitHub ni dans le navigateur.

Architecture proposée :
1. L'EA envoie les données en HTTPS à une **Edge Function Supabase** (`ingest`).
2. L'EA ne possède qu'un **jeton d'ingestion** que tu peux révoquer à tout moment (il ne donne qu'un droit : *écrire* des trades MT5 sur ton compte, jamais lire tes données ni toucher au compte de trading).
3. La clé Supabase puissante reste dans les secrets de la fonction, côté serveur.
4. L'EA ne contient ni mot de passe de trading ni mot de passe Supabase.
5. Dans MT5, il faut autoriser l'adresse de ta fonction dans *Outils → Options → Expert Advisors → WebRequest*.

> [!WARNING]
> Prop firms : certaines limitent ou interdisent les EA ou les outils externes, même en lecture seule. **À vérifier dans le règlement de ta prop firm avant d'installer quoi que ce soit.**

### Séparer données MT5 et données personnelles (ta consigne essentielle)
Aujourd'hui, un trade est un seul enregistrement qui s'écrase en entier (« le plus récent gagne »). Si l'EA et toi modifiez le même enregistrement, **un commentaire pourrait être effacé**. Donc :

- **nouvelle table `mt5_trades`** : uniquement alimentée par l'EA (prix, SL/TP initiaux, historique des SL/TP, partiels, clôture, MFE/MAE) ; jamais modifiée par l'application ;
- **tes trades actuels** (stratégie, confluences, notes, captures, émotions, erreurs, R manqués…) : jamais touchés par l'EA ;
- les deux sont reliés par l'identifiant de position MT5 ; l'application les fusionne à l'affichage.

Une nouvelle synchronisation ne peut donc **pas** écraser un commentaire : elle n'écrit pas au même endroit.

### Règles à trancher ensemble
- **R initial** : le stop initial est celui posé à l'ouverture. Si tu ouvres sans SL puis le places après, il faut une règle (par ex. « premier SL posé »). Dans MT5 il n'y a pas d'autre information.
- **Trade sans SL** : importé mais marqué « R non calculable, à compléter ».
- **Comptes en netting** (une seule position par actif) : les inversions et ajouts compliquent la reconstruction ; en hedging (une position par ordre), c'est direct. Je dois connaître le type de tes comptes.
- **Plusieurs comptes** : un EA par terminal, avec une étiquette de compte (« Compte 100k », sans numéro ni capital, conformément à ton choix d'exprimer tout en R). L'application pourra filtrer par compte.
- **Pas de lots stockés** : on convertit les volumes en pourcentage de la position (50 % clôturé…), comme le modèle actuel.
- **Doublons** : un trade déjà saisi à la main peut être « relié » à une position MT5 (au lieu d'en créer un second). Les trades hors MT5 restent saisissables à la main.

### Coût et limites Supabase (offre gratuite)
Largement suffisant pour des milliers de trades. Surveiller le nombre d'appels de fonctions (voir évolution 3).

---

## 3. Prix en temps réel

### Solutions comparées

| | **MT5 via l'EA (recommandé)** | **Fournisseur externe** | **Widget TradingView** |
|---|---|---|---|
| Prix du broker, spread (bid/ask) | **Oui, exactement ceux de ton terminal** | Non, cotation « marché » : écarts possibles sur indices et CFD | Non |
| Rafraîchissement | 5 à 20 s réglable | Gratuit : souvent limité (quelques requêtes par minute) ; temps réel poussé : payant | Temps réel visuel, aucune donnée exploitable par l'application |
| Coût | Inclus avec l'EA | Gratuit très limité, puis tarifs mensuels (à vérifier) | Gratuit |
| Dépendance | Terminal allumé | Clé d'API à cacher derrière une fonction serveur | Aucune |
| Limite | Prix périmés si le terminal est coupé (l'application affichera « il y a X min » et grisera) | Pas ton broker | Pas ton broker |

Remarque : pour BTCUSD, une source gratuite publique en temps réel existe, mais ce n'est pas la cotation de ton broker.

### Fonctionnement proposé
- L'EA envoie en un seul appel les prix (bid, ask, spread) des actifs choisis toutes les 5, 10 ou 20 secondes, **uniquement quand le marché est ouvert**.
- L'application affiche une bande discrète (actif, prix, spread, âge de la donnée) avec : choix des actifs favoris, intervalle réglable, interrupteur marche/arrêt, grisé si la donnée est ancienne.
- Si une position est ouverte, afficher en plus le **R flottant** en direct (nouveauté utile).

### Contrainte à valider par un prototype
À 10 s d'intervalle, le nombre d'appels pèse sur le quota de l'offre gratuite des fonctions Supabase. Pistes : regrouper tous les actifs en un seul appel, ne rien envoyer hors des heures de marché, et si besoin utiliser une écriture plus légère directement dans la base. Je mesurerai avant de m'engager.

---

## 4. Risques pour l'existant

| Risque | Gravité | Parade |
|---|---|---|
| Le chargement des trades ignore les champs inconnus (nouveaux champs perdus) | Moyenne | Étendre la lecture des trades en même temps que les nouveaux champs ; test de non-régression avec la démo |
| Écrasement de commentaires par la synchro MT5 | Élevée si mal conçu | Tables séparées (voir plus haut) |
| Doublons manuel / automatique | Moyenne | Relier à l'identifiant de position, écran « à relier » |
| Calculs de R altérés | Faible | Je n'y touche pas ; les tests de calcul déjà écrits sont rejoués |
| Mise à jour non reçue sur téléphone (cache) | Faible | Déjà gérée (réseau d'abord) |
| Quota gratuit dépassé | Faible à moyenne | Mesure avant décision ; plan payant ou intervalle plus long |
| Règlement de prop firm | Variable | À vérifier avant installation |

Aucune fonctionnalité existante n'est supprimée ni refaite : tout est ajouté à côté.

---

## 5. Architecture recommandée

```mermaid
flowchart LR
  subgraph PC_ou_VPS["PC ou VPS Windows (toujours allumé)"]
    MT5["Terminal MT5 + EA MQL5"]
  end
  MT5 -- "HTTPS + jeton révocable" --> EF["Supabase Edge Function ingest"]
  EF --> T1[("mt5_trades (lecture seule pour l'app)")]
  EF --> T2[("quotes (prix en direct)")]
  APP["Application GitHub Pages (PC et téléphone)"] -- "connexion utilisateur" --> T0[("items : trades perso, config (existant)")]
  APP --> T1
  APP --> T2
  PHONE["MT5 téléphone"] -. "ordres passés chez le broker" .-> MT5
```

---

## 6. Ordre de développement proposé

1. **Terminer la v1** (en cours) : corriger l'erreur de droits, vérifier la synchro PC↔téléphone, restaurer l'ancienne sauvegarde, utiliser quelques jours.
2. **Évolution 1** : R manqués, MFE, motif, simulateur de partiels. Aucun prérequis, gain d'analyse immédiat, et on conçoit les champs pour que l'EA puisse les remplir plus tard.
3. **Import de l'historique MT5 par fichier** (rapport HTML/CSV) : zéro infrastructure, valide la correspondance MT5 → R, les doublons et la séparation données techniques / personnelles.
4. **EA + fonction `ingest`** : trades en direct, historique des SL/TP, BE, partiels, clôtures, rattrapage au redémarrage. C'est le plus gros gain de temps.
5. **MFE / MAE automatiques** calculés par l'EA : remplit l'évolution 1 sans saisie.
6. **Prix en temps réel** : réutilise le même EA ; l'affichage dans l'application est ensuite léger.

Pourquoi cet ordre : l'étape 2 apporte de la valeur sans risque ni infrastructure ; les étapes 3 à 5 s'appuient sur des champs déjà conçus ; l'étape 6 est la moins coûteuse une fois l'étape 4 faite.

## 7. Ce que je ne peux pas faire seul
- Compiler et tester l'EA dans MT5 : il faudra le faire sur **compte démo** avec moi (je peux écrire le code et un mode de test, pas l'exécuter).
- Créer la fonction Supabase : possible via le tableau de bord Supabase (copier-coller) ou en installant leur outil en ligne de commande. Je te guiderai.
- Vérifier le règlement de ta prop firm.

## 8. Questions pour affiner
1. Quel(s) broker(s) et quels types de comptes (**hedging** ou **netting**) ? Combien de comptes MT5 ?
2. Prop firm ou comptes personnels ? Si prop : laquelle ?
3. Tes ordres sont-ils passés surtout depuis le téléphone ou depuis MT5 PC ?
4. Peux-tu laisser un PC allumé en permanence, ou accepterais-tu un VPS (~10–15 €/mois) ?
5. Ouvres-tu toujours ton SL à l'ouverture, ou le places-tu parfois après ?
6. Veux-tu que les trades MT5 créent automatiquement une fiche « à compléter » dans l'Historique ?
7. Quels actifs veux-tu suivre en direct, et quel intervalle (5, 10 ou 20 s) ?
