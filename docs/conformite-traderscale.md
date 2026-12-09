# Conformité TraderScale : automatisation MT5

> Vérification faite le 2026-12-09 sur le centre d'aide officiel de TraderScale (<https://help.traderscale.com>), pages des programmes **Pro 2.0** et **Flex**, et recherche « Expert Advisors ». Les règles peuvent changer : à revérifier avant toute décision.

## Ce que disent les règles officielles

**« EAs, bots & trading tools — Manual trading only »** (programmes Pro 2.0 et Flex, comptes d'évaluation et financés) :

> No automatic execution or management. Analysis tools need approval. EAs, bots, scripts, automated signals and tools that open, modify, manage or close trades are prohibited in evaluation and funded accounts. This includes automated trailing stops and auto-breakeven tools. Charting, alerts, calculators and tools such as Magic Keys need support approval before use. Approval of an analysis tool never permits automated execution or trade management.

Et la FAQ « Can I use EAs, bots or trade copiers? » : *No. You must place every trade yourself. Expert Advisors, bots, scripts and automatic trade copiers are prohibited…*

**« Copying & coordinated trading — No automatic copying »** : *Copiers, bridges, scripts and automatically executed signals are not allowed.*

**Sanction :** suspension, résiliation du compte ou disqualification des paiements.

## Conséquences pour les évolutions prévues

| Évolution | Verdict | Pourquoi |
|---|---|---|
| EA MQL5 qui **lit** les trades et les envoie à Supabase | **Non autorisée par défaut** | Un EA est un « script » installé sur le compte. Même en lecture seule, les règles exigent une **approbation écrite du support** pour tout outil, et parlent de « bridges, scripts ». Risque réel de disqualification. |
| EA qui envoie les **prix** du broker | **Idem** | Même programme, même exigence d'approbation. |
| Tout programme qui **modifie** SL/TP, passe en BE, clôture | **Interdit** | Explicitement cité (auto-breakeven, trailing automatique). Ne sera jamais développé. |
| **Import manuel** d'un rapport d'historique exporté depuis MT5 | **Aucun problème identifié** | C'est un export de tes propres données, effectué par toi, sans aucun outil sur le compte. |
| Affichage de prix d'un **fournisseur externe**, sans lien avec le compte | **Aucun problème identifié** | Aucun accès au compte ; mais les prix diffèrent de ceux du broker (spread, écarts sur indices). |
| Mot de passe *investor* donné à un service tiers | **À éviter sans accord** | Outil externe non approuvé ; et ce mot de passe ne doit pas être confié à un tiers. |

## Décision

Par défaut, **la synchronisation automatique MT5 et les prix du broker sont suspendus** : le journal s'utilise tel quel, avec saisie manuelle. L'import par fichier (évolution 2) reste envisageable.

Si un jour l'automatisation en lecture seule est souhaitée, la seule voie est de demander une **approbation écrite** au support TraderScale (support@traderscale.com), puis de la conserver. Sans réponse positive claire : ne pas installer.

## Point à clarifier

TraderScale propose **MT5 et Match-Trader** : la plateforme réellement utilisée sur le compte doit être confirmée (l'import par fichier dépend du format de rapport de la plateforme).
