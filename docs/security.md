# Sécurité

## Modèle de menace

| Menace | Contre-mesure |
| --- | --- |
| Un tiers agit sur une mission | `onlyClient`, `onlyFreelancer`, `onlyArbitrator`, `projectExists` |
| Double paiement / double résolution | `inStatus` + statut terminal modifié avant le transfert |
| Réentrance pendant un remboursement | `nonReentrant` + Checks-Effects-Interactions |
| Destinataire qui refuse les ETH | `_transfer` vérifie le retour de `call` et revert `Transfer failed` |
| ETH forcés dans le contrat | comptabilité interne `totalEscrowed`, `totalLocked()` ne lit pas le solde |
| Saisie géante (gas griefing / bloat) | bornes description 280, URI 512, motif 280 |
| Partie silencieuse qui bloque les fonds | `SUBMISSION_TIMEOUT` et `APPROVAL_TIMEOUT` (7 jours) |
| Conflit d'intérêts de l'arbitre | `createProject` interdit à l'arbitre d'être client ou freelance |
| Rejeu / mauvais réseau | `chainId` vérifié dans le frontend avant toute écriture |

## Choix d'implémentation

- **Checks-Effects-Interactions** : `status`, `totalEscrowed` et les événements sont
  mis à jour avant l'appel `call`.
- **Transfert par `call`** plutôt que `transfer` : compatible avec les contrats
  destinataires et permet de détecter l'échec.
- **Pas de retrait libre** : chaque sortie de fonds correspond à une transition
  métier (`cancelProject`, `approveWork`, `claimPayment`, `resolveDispute`).
- **Pas de `receive`/`fallback`** : impossible d'envoyer des ETH par erreur ; seuls
  les dépôts de `createProject` sont comptabilisés.
- **Pas de token ni de NFT** : moins de contrats, moins d'approvals, moins de
  dépendances. Le périmètre ETH natif suffit au besoin d'escrow.

## Limites connues

- L'arbitre est une adresse unique : la résolution des litiges est centralisée.
- Le contrat ne juge pas la qualité du travail ; il applique des règles.
- Le freelance doit appeler `claimPayment` après le délai : il n'y a pas de keeper
  qui libère automatiquement les fonds.
- Si le destinataire refuse les ETH, la transaction échoue ; le litige reste
  disponible pour débloquer les fonds autrement.
- Les descriptions et motifs sont publics : ne jamais y mettre de données
  personnelles ou de secrets.

## Vérifications automatisées

- 64 tests Hardhat couvrant permissions, états, montants, événements, bornes,
  délais, réentrance, refus d'ETH et comptabilité forcée.
- `npm run coverage` pour la couverture (optionnel).
- CI GitHub Actions : `npm test` + build du frontend.
