# Soutenance — plan et démonstration

## Préparation (5 minutes avant)

```bash
npm install
npm run frontend:install
npm run node                 # terminal 1
npm run deploy:local         # terminal 2
npm run frontend:dev         # terminal 3
```

Importer dans MetaMask les comptes #0 (arbitre), #1 (Alice), #2 (Bob), #3 (Charlie)
avec les clés affichées par `npm run node`, puis se placer sur Hardhat Local
(chaîne 31337, RPC `http://127.0.0.1:8545`).

## Déroulé suggéré

1. **Contexte** : le problème de confiance dans les paiements freelance, la promesse
   de l'escrow, le périmètre ETH natif (pas de token/NFT).
2. **Contrat** : machine à états, permissions, délais, comptabilité interne.
3. **Démo interface** : scénario A puis scénario B, puis C et D si le temps le permet.
4. **Preuves** : journal d'événements, `npm test` (64 tests), CI.
5. **Limites et perspectives** : arbitre unique, pas de jugement de qualité, keeper
   possible pour `claimPayment`.

## Scénario A — paiement réussi

1. Connecter Alice (#1).
2. Créer une mission de 1 ETH pour Bob (#2).
3. Connecter Bob : la mission apparaît dans « Missions à réaliser ».
4. Bob accepte, puis soumet une référence de livraison.
5. Reconnecter Alice : « Valider et payer le freelance ».
6. Vérifier : statut `Completed`, `PaymentReleased` dans le journal, 1 ETH reçu par
   Bob (hors gas).

## Scénario B — rejet d'un accès non autorisé

1. Connecter Charlie (#3).
2. Constater qu'aucune action ne lui est proposée sur la mission d'Alice et Bob.
3. Montrer le rejet on-chain avec `npm run demo` (scénario B) ou Remix :
   `acceptProject` depuis Charlie revert `Only designated freelancer`.

## Scénario C — litige

1. Bob soumet le travail.
2. Alice ouvre un litige avec un motif.
3. Connecter l'arbitre (#0) : le litige apparaît dans « Litiges à trancher ».
4. Choisir « Rembourser le client » ou « Payer le freelance ».
5. Vérifier `DisputeResolved` et `ProjectRefunded` / `PaymentReleased`.

## Scénario D — délai de validation

En local, le délai de 7 jours est simulé :

```bash
SCENARIO=D npm run demo
# PowerShell : $env:SCENARIO="D"; npm run demo
```

Le script crée une mission, fait accepter et soumettre Bob, vérifie que
`claimPayment` est refusé avant le délai, avance le temps de 7 jours, puis fait
réclamer le paiement. Vérifier `PaymentClaimed` et le statut `Completed`.

## Points à souligner

- Aucune action n'est possible sans signature dans le portefeuille.
- Les fonds ne sortent que par une transition métier explicite.
- `totalLocked()` reste juste même si des ETH sont forcés dans le contrat.
- Les délais évitent qu'une partie silencieuse bloque indéfiniment les fonds.
- L'interface n'expose jamais de « mode démo » : elle reflète le rôle réel du compte.
