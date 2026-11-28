# Architecture

## Vue d'ensemble

TrustEscrow est une DApp à trois couches :

1. **Contrat** (`contracts/TrustEscrow.sol`) : machine à états, permissions, dépôt et
   libération des ETH, comptabilité interne, événements.
2. **Accès chaîne** (`frontend/src/services/blockchain.js`) : lecture via un
   `JsonRpcProvider`, écriture via `BrowserProvider` + MetaMask, normalisation des
   projets, traduction des erreurs de revert.
3. **Interface** (`frontend/src/`) : React + Vite + React Router. Les hooks
   (`useWallet`, `useEscrowData`, `useTransaction`, `useToast`) isolent la logique
   de l'affichage ; les pages et composants restent déclaratifs.

## Contrat

- Un seul contrat, sans proxy ni module externe : le périmètre est volontairement
  compact et vérifiable.
- **ETH natif uniquement**. Aucun ERC-20 ni NFT : le cahier des charges l'autorise
  lorsque le sujet ne le justifie pas. Cela supprime les dépendances de tokens et
  les approvals.
- `ReentrancyGuard` (OpenZeppelin) sur les fonctions qui transfèrent des ETH.
- Aucun `receive`/`fallback` : les fonds entrent seulement par `createProject`.
- `arbitrator` est `immutable`, fixé au déploiement.
- `totalEscrowed` suit les fonds réellement déposés. `totalLocked()` renvoie cette
  valeur et non `address(this).balance`, donc des ETH forcés (selfdestruct, coinbase)
  ne faussent pas les comptes.

### Machine à états

```
Created --acceptProject--> Accepted --submitWork--> Submitted --approveWork--> Completed
   |                          |                        |
   |                          |                        +--claimPayment (7 j)--> Completed
   |                          +--raiseDispute (7 j)--> Disputed
   +--cancelProject--> Cancelled                         |
                                                         +--resolveDispute(true)--> Completed
                                                         +--resolveDispute(false)-> Refunded
```

`Completed`, `Refunded` et `Cancelled` sont terminaux.

### Délais et bornes

| Constante | Valeur | Rôle |
| --- | --- | --- |
| `SUBMISSION_TIMEOUT` | 7 jours | le client peut ouvrir un litige si le freelance accepte sans soumettre |
| `APPROVAL_TIMEOUT` | 7 jours | le freelance peut réclamer le paiement si le client ne valide pas |
| `MAX_DESCRIPTION_LENGTH` | 280 | borne la description stockée |
| `MAX_URI_LENGTH` | 512 | borne la référence de livraison |
| `MAX_REASON_LENGTH` | 280 | borne le motif de litige |

`getTimeouts()` expose les deux délais pour que l'interface affiche les bonnes
actions sans dupliquer les constantes.

## Frontend

- `App.jsx` compose les hooks et les routes ; il ne contient plus la logique de
  portefeuille, de lecture ou de transaction.
- `useWallet` gère la connexion, le changement de réseau et les événements MetaMask.
- `useEscrowData` lit le contrat toutes les 4 secondes et expose projets, événements,
  arbitre, fonds bloqués, délais et timestamp courant.
- `useTransaction` vérifie le compte et le réseau, envoie la transaction, affiche le
  toast et rafraîchit les données.
- `ProjectCard` n'affiche que les actions autorisées par le rôle réel et l'état.
- `ProjectDetails` et `ContractInfo` rendent les données publiques vérifiables
  (adresses, dates, montants, réseau, ABI/adresse du contrat).

## Déploiement

`scripts/deploy.js` déploie le contrat et exporte `{ address, chainId, abi }` vers
`frontend/src/contracts/TrustEscrow.json`. Le frontend lit ce fichier ; après chaque
redémarrage du nœud local, il faut redéployer pour obtenir une adresse valide.
