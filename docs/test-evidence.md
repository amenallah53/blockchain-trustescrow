# Preuves de test

## Commandes

```bash
npm test            # compile + exécute les 64 tests Hardhat
npm run coverage    # couverture (optionnel)
npm run frontend:build
```

## Résultat attendu

```
64 passing
```

Les tests utilisent le réseau Hardhat en mémoire : aucun nœud local n'est requis.

## Couverture des règles

| Règle | Tests représentatifs |
| --- | --- |
| RM01 client = créateur | `createProject` : création, `ProjectCreated` |
| RM02 montant > 0 | « rejette un montant nul » |
| RM03 client ≠ freelance | « rejette client == freelance » |
| RM04 freelance désigné | « rejette un intrus », « rejette le client et l'arbitre » |
| RM05 soumission par le freelance | `submitWork`, « rejette un non-freelance » |
| RM06 validation par le client | `approveWork`, « rejette un non-client » |
| RM07 paiement unique | « empêche le double paiement », « empêche de résoudre deux fois » |
| RM08 litige client ou freelance | `raiseDispute` (soumission et délai) |
| RM09 arbitre seul | `resolveDispute`, « rejette client, freelance et intrus » |
| RM10 états terminaux | « 2e annulation », « résoudre deux fois », litige après `Completed` |
| RM11 fonds selon les règles | « refuse les ETH envoyés directement », absence de retrait libre |
| RM12 délai de soumission | « rejette un litige client avant le délai », « ... après le délai » |
| RM13 délai de validation | `claimPayment` : avant/après délai, non-freelance, litige, refus d'ETH |

## Cas de sécurité

- **Réentrance** : `MockActor` tente de rappeler le contrat pendant un remboursement ;
  la transaction est bloquée par `nonReentrant`.
- **Refus d'ETH** : `MockActor` refuse les ETH ; `approveWork`/`claimPayment` revert
  et l'état reste cohérent.
- **Comptabilité forcée** : des ETH sont injectés via `hardhat_setBalance` ;
  `totalLocked()` reste égal aux dépôts réels.
- **Bornes** : description, URI et motif sont testés à la longueur maximale et
  au-delà.

## CI

`.github/workflows/ci.yml` exécute :

1. `npm ci` puis `npm test` pour les contrats ;
2. `npm ci` puis `npm run build` dans `frontend/`.
