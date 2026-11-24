# TrustEscrow

DApp d'escrow (paiement sécurisé) entre **clients** et **freelances** sur Ethereum.
Le client dépose les ETH dans un smart contract ; les fonds ne sont libérés que selon les règles codées
(validation du client, ou décision de l'arbitre en cas de litige).

Projet Blockchain IGL4 2026 : Solidity, Hardhat, React, Ethers.js, MetaMask.

## 1. Prérequis et versions utilisées

| Outil | Version |
| --- | --- |
| Node.js | 18 ou plus (testé avec 22) |
| Hardhat | 2.x (`^2.26`) avec `@nomicfoundation/hardhat-toolbox` 6.x |
| Solidity | 0.8.24 |
| OpenZeppelin Contracts | 5.x (`ReentrancyGuard`) |
| Ethers.js | 6.x |
| React / Vite | 18 / 5 |
| MetaMask | extension navigateur |

La première compilation télécharge le compilateur Solidity : une connexion internet est nécessaire une seule fois.

## 2. Installation

```bash
# à la racine du projet
npm install
npm run frontend:install
```

## 3. Lancer le projet en local (3 terminaux)

```bash
# Terminal 1 : blockchain locale (garde les 20 comptes de test et leurs clés affichés)
npm run node

# Terminal 2 : déployer le contrat (exporte adresse + ABI vers le frontend)
npm run deploy:local

# Terminal 3 : interface web
npm run frontend:dev      # http://localhost:5173
```

> **À refaire après chaque redémarrage du nœud** : `npm run deploy:local`, puis recharger la page.
> Si MetaMask signale une erreur de nonce : Paramètres > Avancé > « Effacer les données d'activité ».

### Configurer MetaMask

1. Dans l'interface, cliquez sur **Connecter MetaMask** : le réseau *Hardhat Local* (chaîne 31337, RPC `http://127.0.0.1:8545`) est proposé automatiquement.
2. Importez les comptes de test avec les clés privées affichées par `npm run node` (comptes publics de Hardhat, sans valeur réelle).
   Ne copiez jamais ces clés dans le dépôt.

| Compte | Rôle | Adresse |
| --- | --- | --- |
| #0 | Arbitre (désigné au déploiement) | `0xf39F…2266` |
| #1 | Alice, client | `0x7099…79C8` |
| #2 | Bob, freelance | `0x3C44…93BC` |
| #3 | Charlie, intrus | `0x90F7…b906` |

## 4. Tests automatisés

```bash
npm test            # 48 tests : règles métier, permissions, événements, réentrance
npm run coverage    # couverture de code (optionnel)
```

Les tests couvrent chaque règle métier RM01 à RM11, les montants (`changeEtherBalances`), les événements et deux attaques
simulées par `contracts/mocks/MockActor.sol` : une tentative de réentrance et un destinataire qui refuse les ETH.

## 5. Scénarios de démonstration

### En ligne de commande (preuve reproductible)

```bash
npm run demo                 # scénarios A, B et C
SCENARIO=B npm run demo      # un seul scénario (Windows PowerShell : $env:SCENARIO="B"; npm run demo)
```

### Dans l'interface (soutenance)

| Scénario | Étapes |
| --- | --- |
| **A. Paiement réussi** | Alice (onglet Client) crée une mission de 1 ETH pour Bob, puis Bob (onglet Freelance) accepte et soumet, puis Alice valide : Bob reçoit 1 ETH. |
| **B. Accès non autorisé** | Alice crée une mission pour Bob. Avec le compte Charlie, activez **Mode test des rejets**, ouvrez l'onglet Freelance et cliquez sur « Accepter la mission » : le contrat rejette (« seul le freelance désigné… »). Essayez aussi un montant de 0 ETH ou Alice comme freelance. |
| **C. Litige** | Après la soumission de Bob, Alice ouvre un litige. Avec le compte arbitre (onglet Arbitre), cliquez sur « Rembourser le client » : Alice récupère ses ETH. |

L'onglet **Journal** affiche tous les événements émis par le contrat (preuve de traçabilité).

## 6. Utilisation avec Remix (alternative sans Hardhat)

1. Ouvrez https://remix.ethereum.org et copiez `contracts/TrustEscrow.sol` (l'import `@openzeppelin/contracts/...` est résolu automatiquement).
2. Compilateur 0.8.24, environnement **Remix VM**.
3. Déployez `TrustEscrow` avec, comme argument du constructeur, l'adresse du premier compte (l'arbitre).
4. Utilisez la liste « Account » pour jouer Alice, Bob et Charlie ; renseignez « Value » en ETH pour `createProject`.

## 7. Structure du dépôt

```
TrustEscrow/
├── contracts/
│   ├── TrustEscrow.sol          contrat principal
│   └── mocks/MockActor.sol      contrat de test (réentrance, refus d'ETH)
├── tests/TrustEscrow.test.js    tests Hardhat / Chai
├── scripts/
│   ├── deploy.js                déploiement + export ABI vers le frontend
│   └── demo.js                  scénarios A, B, C en ligne de commande
├── frontend/                    React + Vite + Ethers.js
│   └── src/
│       ├── services/blockchain.js   MetaMask, lecture/écriture, erreurs traduites
│       ├── components/              Navbar, ProjectCard, StatusBadge, Lifecycle, EventLog, Toast
│       ├── pages/                   Home, ClientDashboard, FreelancerDashboard, AdminDashboard
│       └── contracts/TrustEscrow.json  adresse + ABI (généré par deploy.js)
├── docs/                        diagrammes et rapport (à compléter)
├── hardhat.config.js
└── .env.example                 variables Sepolia (optionnel)
```

## 8. Le contrat en bref

Machine à états : `Created → Accepted → Submitted → Completed`, avec les sorties `Cancelled` (avant acceptation),
`Disputed → Completed | Refunded`. `Completed`, `Refunded` et `Cancelled` sont terminaux.

| Fonction | Qui | État requis | Effet |
| --- | --- | --- | --- |
| `createProject(freelancer, description)` payable | tout compte (devient client) | n/a | dépose les ETH, état `Created` |
| `acceptProject(id)` | freelance désigné | `Created` | `Accepted` |
| `cancelProject(id)` | client | `Created` | rembourse, `Cancelled` |
| `submitWork(id, deliveryURI)` | freelance désigné | `Accepted` | `Submitted` |
| `approveWork(id)` | client | `Submitted` | paie le freelance, `Completed` |
| `raiseDispute(id, reason)` | client ou freelance | `Submitted` | `Disputed` |
| `resolveDispute(id, payFreelancer)` | arbitre | `Disputed` | paie le freelance (`Completed`) ou rembourse (`Refunded`) |

Événements : `ProjectCreated`, `ProjectAccepted`, `WorkSubmitted`, `DisputeRaised`, `DisputeResolved`,
`PaymentReleased`, `ProjectRefunded`, `ProjectCancelled`.

### Traçabilité des règles métier

| Règle | Implémentation | Test |
| --- | --- | --- |
| RM01 client = créateur | `createProject` (`msg.sender` devient client) | createProject |
| RM02 montant > 0 | `require(msg.value > 0)` | « rejette un montant nul » |
| RM03 client ≠ freelance | `require(_freelancer != msg.sender)` | « rejette client == freelance » |
| RM04 freelance désigné | `onlyFreelancer` | « rejette un intrus » |
| RM05 soumission par le freelance | `onlyFreelancer` + `Accepted` | submitWork |
| RM06 validation par le client | `onlyClient` | « rejette un non-client » |
| RM07 paiement unique | `inStatus` + statut modifié avant le transfert | « empêche le double paiement » |
| RM08 litige client ou freelance | `raiseDispute` | raiseDispute |
| RM09 arbitre seul | `onlyArbitrator` | resolveDispute |
| RM10 états terminaux | `inStatus` sur chaque fonction | tests « 2e annulation », « résoudre deux fois » |
| RM11 fonds retirés selon les règles | aucun `receive`/`fallback`, aucune fonction de retrait libre | « refuse les ETH envoyés directement » |

Ajout au cahier des charges : l'arbitre ne peut pas être client ni freelance d'une mission (conflit d'intérêts).

## 9. Sécurité

- Pattern **Checks-Effects-Interactions** : l'état est modifié avant tout transfert d'ETH.
- `ReentrancyGuard` (OpenZeppelin) sur les fonctions qui envoient des ETH.
- Transfert par `call` avec vérification du résultat (`Transfer failed`).
- Aucune donnée personnelle ni fichier sur la chaîne : seulement une description courte et une référence de livraison (`deliveryURI`).
- Comptes et fonds de test uniquement. Le fichier `.env` est ignoré par Git.

## 10. Limites du prototype

- L'arbitre est une adresse unique fixée au déploiement : la résolution des litiges est centralisée et il faut lui faire confiance.
- Le contrat ne peut pas juger la qualité du travail ; il applique des règles, il ne vérifie pas la vérité de la livraison.
- Un client silencieux peut bloquer un freelance : il n'y a pas de délai de validation automatique (amélioration possible : paiement après un délai).
- Si l'adresse d'un freelance est un contrat qui refuse les ETH, le paiement échoue ; il reste le litige pour débloquer les fonds.
- Frais de gas à chaque opération ; description et motifs de litige visibles publiquement.
- Une adresse mal saisie à la création désigne un mauvais freelance : le client peut seulement annuler avant acceptation.

## 11. Testnet public (optionnel)

Copiez `.env.example` vers `.env`, renseignez `SEPOLIA_RPC_URL` et la clé d'un compte de test dédié, puis `npm run deploy:sepolia`.
Pour le frontend, définissez `VITE_RPC_URL` avec la même URL RPC.
