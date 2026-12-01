# TrustEscrow

**DApp d'escrow (paiement sécurisé) entre clients et freelances sur Ethereum.**

Le client dépose les ETH dans un smart contract ; les fonds ne sont libérés que selon les règles codées
(validation du client, réclamation du freelance après le délai de validation, ou décision de l'arbitre en cas de litige).

> **Périmètre** : le contrat gère uniquement des ETH natifs. Aucun token ERC-20 ni NFT n'est nécessaire : le cahier des
> charges autorise explicitement à ne pas les utiliser lorsque le sujet ne les justifie pas. Ce choix réduit les
> dépendances et la surface d'attaque.

![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?logo=solidity)
![Hardhat](https://img.shields.io/badge/Hardhat-2.x-f7d94c)
![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=12201c)
![Ethers.js](https://img.shields.io/badge/Ethers.js-6-2c5b9a)
![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite)
![MetaMask](https://img.shields.io/badge/MetaMask-extension-f6851b)

> Projet Blockchain IGL4 2026 : Solidity, Hardhat, React, Ethers.js, MetaMask.

## Sommaire

1. [Prérequis et versions](#1-prérequis-et-versions)
2. [Installation](#2-installation)
3. [Lancer le projet en local](#3-lancer-le-projet-en-local)
4. [Tests automatisés](#4-tests-automatisés)
5. [Conception et diagrammes](#5-conception-et-diagrammes)
6. [Utilisation de l'application](#6-utilisation-de-lapplication)
7. [Le contrat en bref](#7-le-contrat-en-bref)
8. [Sécurité](#8-sécurité)
9. [Structure du dépôt](#9-structure-du-dépôt)
10. [Remix (alternative sans Hardhat)](#10-remix-alternative-sans-hardhat)
11. [Testnet public (optionnel)](#11-testnet-public-optionnel)
12. [Limites et perspectives](#12-limites-et-perspectives)

---

## 1. Prérequis et versions

| Outil | Version |
| --- | --- |
| Node.js | 18 ou plus (testé avec 22) |
| Hardhat | 2.x (`^2.26`) avec `@nomicfoundation/hardhat-toolbox` 6.x |
| Solidity | 0.8.24 |
| OpenZeppelin Contracts | 5.x (`ReentrancyGuard`) |
| Ethers.js | 6.x |
| React / Vite | 18 / 5 |
| React Router | 6.x |
| MetaMask | extension navigateur |

La première compilation télécharge le compilateur Solidity : une connexion internet est nécessaire une seule fois.

## 2. Installation

```bash
# à la racine du projet
npm install
npm run frontend:install
```

## 3. Lancer le projet en local

Trois terminaux :

```bash
# Terminal 1 : blockchain locale (affiche les 20 comptes de test et leurs clés)
npm run node

# Terminal 2 : déployer le contrat (exporte adresse + ABI vers le frontend)
npm run deploy:local

# Terminal 3 : interface web
npm run frontend:dev      # http://localhost:5173
```

> Après chaque redémarrage du nœud, redéployez avec `npm run deploy:local`, puis rechargez la page.
> Le nœud local repart avec des nonces à zéro. Si MetaMask affiche « Nonce too high », effacez
> les données d'activité du compte sur *Hardhat Local* dans **Paramètres > Avancé > Effacer les données d'activité**,
> puis reconnectez le portefeuille. Cela synchronise le nonce MetaMask avec le nœud redémarré.

### Configurer MetaMask

1. Dans l'interface, cliquez sur **Connecter le portefeuille** : le réseau *Hardhat Local* (chaîne 31337, RPC `http://127.0.0.1:8545`) est proposé automatiquement.
2. Importez les comptes de test avec les clés privées affichées par `npm run node` (comptes publics de Hardhat, sans valeur réelle).
   Ne copiez jamais ces clés dans le dépôt.

| Compte | Rôle | Adresse |
| --- | --- | --- |
| #0 | Arbitre (désigné au déploiement) | `0xf39F…2266` |
| #1 | Alice, client | `0x7099…79C8` |
| #2 | Bob, freelance | `0x3C44…93BC` |
| #3 | Charlie, tiers | `0x90F7…b906` |

> Ces adresses sont fournies à titre de configuration locale. L'interface ne les préremplit jamais et n'expose aucun « mode démonstration » : seules les actions autorisées par le rôle réel du compte connecté sont proposées.

## 4. Tests automatisés

```bash
npm test            # 64 tests : règles métier, permissions, événements, délais, réentrance
npm run coverage    # couverture de code (optionnel)
```

Les tests couvrent chaque règle métier RM01 à RM13, les montants (`changeEtherBalances`), les événements, les bornes de
saisie, les délais de soumission/validation et deux attaques simulées par `contracts/mocks/MockActor.sol` : une tentative
de réentrance et un destinataire qui refuse les ETH. Un test vérifie aussi que `totalLocked` reste fiable même si des ETH
sont forcés dans le contrat.

## 5. Conception et diagrammes

### 5.1. Cas d'utilisation

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#dcebe6','primaryBorderColor':'#14584a','primaryTextColor':'#0e4237','lineColor':'#2c5b9a','fontFamily':'Segoe UI, sans-serif'}}}%%
flowchart LR
  classDef actor fill:#dcebe6,stroke:#14584a,stroke-width:2px,color:#0e4237
  classDef usecase fill:#ffffff,stroke:#2c5b9a,stroke-width:1.5px,color:#12201c
  classDef dispute fill:#f6dcd8,stroke:#a63a2e,stroke-width:1.5px,color:#a63a2e

  subgraph Actors["Acteurs"]
    C["Client"]:::actor
    F["Freelance"]:::actor
    A["Arbitre"]:::actor
  end

  subgraph System["TrustEscrow"]
    UC1(["Créer et financer une mission"]):::usecase
    UC2(["Accepter une mission"]):::usecase
    UC3(["Soumettre le travail"]):::usecase
    UC4(["Valider et payer"]):::usecase
    UC5(["Annuler avant acceptation"]):::usecase
    UC6(["Ouvrir un litige"]):::dispute
    UC7(["Trancher un litige"]):::dispute
    UC8(["Consulter le journal"]):::usecase
    UC9(["Réclamer le paiement après délai"]):::usecase
  end

  C --> UC1
  C --> UC4
  C --> UC5
  C --> UC6
  C --> UC8
  F --> UC2
  F --> UC3
  F --> UC6
  F --> UC8
  F --> UC9
  A --> UC7
  A --> UC8
```

Le client finance et valide. Le freelance exécute. L'arbitre n'intervient qu'en cas de litige. Un tiers (comme Charlie)
n'a aucune action sur une mission dont il n'est pas partie.

### 5.2. Séquence — scénario normal

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#dcebe6','actorBorder':'#14584a','actorTextColor':'#0e4237','signalColor':'#2c5b9a','signalTextColor':'#12201c','labelBoxBkgColor':'#dde8f6','labelBoxBorderColor':'#2c5b9a','noteBkgColor':'#f6e8d0','noteBorderColor':'#a8650a','fontFamily':'Segoe UI, sans-serif'}}}%%
sequenceDiagram
  autonumber
  actor C as Client (Alice)
  participant UI as Interface web
  participant MM as MetaMask
  participant SC as TrustEscrow
  actor F as Freelance (Bob)

  C->>UI: Saisit la mission (freelance, montant, description)
  UI->>MM: eth_sendTransaction (createProject + ETH)
  MM-->>C: Demande de signature
  C-->>MM: Signature
  MM->>SC: createProject(freelancer, description) {value}
  SC-->>SC: require(...) et dépôt des ETH
  SC-->>UI: ProjectCreated(id)
  UI-->>F: La mission apparaît dans son espace
  F->>UI: Accepte puis soumet la livraison
  UI->>MM: acceptProject / submitWork
  MM->>SC: Transactions signées
  SC-->>UI: ProjectAccepted, WorkSubmitted
  alt Le client valide sous 7 jours
    C->>UI: Valide la livraison
    UI->>MM: approveWork(id)
    MM->>SC: approveWork(id)
    SC-->>F: Transfert des ETH (PaymentReleased)
  else Client silencieux après 7 jours
    F->>UI: Réclame le paiement
    UI->>MM: claimPayment(id)
    MM->>SC: claimPayment(id)
    SC-->>F: Transfert des ETH (PaymentClaimed)
  end
```

### 5.3. Séquence — scénario de litige

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#f6dcd8','actorBorder':'#a63a2e','actorTextColor':'#a63a2e','signalColor':'#a63a2e','signalTextColor':'#12201c','labelBoxBkgColor':'#f6e8d0','labelBoxBorderColor':'#a8650a','noteBkgColor':'#f6e8d0','noteBorderColor':'#a8650a','fontFamily':'Segoe UI, sans-serif'}}}%%
sequenceDiagram
  autonumber
  actor C as Client
  actor F as Freelance
  participant SC as TrustEscrow
  actor A as Arbitre

  Note over C,F: Travail soumis, ou mission acceptée depuis plus de 7 jours sans soumission
  C->>SC: raiseDispute(id, motif)
  SC-->>SC: status = Disputed, disputedBy = client
  SC-->>F: DisputeRaised(id, client)
  A->>SC: resolveDispute(id, payFreelancer)
  alt payFreelancer = true
    SC-->>F: PaymentReleased (statut Completed)
  else payFreelancer = false
    SC-->>C: ProjectRefunded (statut Refunded)
  end
```

### 5.4. Machine à états — cycle de vie d'une mission

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#dcebe6','primaryBorderColor':'#14584a','primaryTextColor':'#0e4237','lineColor':'#2c5b9a','fontFamily':'Segoe UI, sans-serif'}}}%%
stateDiagram-v2
  direction LR
  [*] --> Created: createProject + dépôt
  Created --> Accepted: acceptProject (freelance)
  Created --> Cancelled: cancelProject (client)
  Accepted --> Submitted: submitWork (freelance)
  Accepted --> Disputed: raiseDispute (client, après 7 j sans soumission)
  Submitted --> Completed: approveWork (client) ou claimPayment (freelance, après 7 j)
  Submitted --> Disputed: raiseDispute (client/freelance)
  Disputed --> Completed: resolveDispute(true)
  Disputed --> Refunded: resolveDispute(false)
  Completed --> [*]
  Refunded --> [*]
  Cancelled --> [*]

  classDef terminal fill:#14584a,stroke:#0e4237,color:#ffffff
  classDef dispute fill:#f6dcd8,stroke:#a63a2e,color:#a63a2e
  class Completed terminal
  class Refunded terminal
  class Cancelled terminal
  class Disputed dispute
```

`Completed`, `Refunded` et `Cancelled` sont terminaux : aucune transition n'en repart.

### 5.5. Architecture technique

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#dcebe6','primaryBorderColor':'#14584a','primaryTextColor':'#0e4237','lineColor':'#2c5b9a','fontFamily':'Segoe UI, sans-serif'}}}%%
flowchart LR
  classDef ui fill:#dde8f6,stroke:#2c5b9a,color:#12201c
  classDef wallet fill:#f6e8d0,stroke:#a8650a,color:#a8650a
  classDef chain fill:#dcebe6,stroke:#14584a,color:#0e4237

  subgraph Browser["Navigateur"]
    U["React + Vite<br/>pages et composants"]:::ui
    E["ethers.js<br/>BrowserProvider"]:::ui
    W["MetaMask<br/>signature"]:::wallet
    R["ethers.js<br/>JsonRpcProvider (lecture)"]:::ui
  end

  subgraph Local["Nœud local Hardhat"]
    N["JSON-RPC :8545"]:::chain
    S["TrustEscrow.sol"]:::chain
  end

  U --> E --> W
  W -->|transactions signées| N
  U --> R
  R -->|lecture publique| N
  N --> S
  S -->|événements| R
```

L'écriture passe par MetaMask ; la lecture passe par un `JsonRpcProvider` direct, ce qui permet de consulter les missions
et le journal même sans portefeuille connecté.

### 5.6. Modèle de données

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#dcebe6','primaryBorderColor':'#14584a','primaryTextColor':'#0e4237','lineColor':'#2c5b9a','fontFamily':'Segoe UI, sans-serif'}}}%%
classDiagram
  class Project {
    +uint256 id
    +address client
    +address freelancer
    +uint256 amount
    +Status status
    +string description
    +string deliveryURI
    +uint256 createdAt
    +uint256 acceptedAt
    +uint256 submittedAt
    +address disputedBy
  }
  class Status {
    <<enumeration>>
    Created
    Accepted
    Submitted
    Disputed
    Completed
    Refunded
    Cancelled
  }
  class TrustEscrow {
    +address arbitrator
    +uint256 projectCounter
    +uint256 totalEscrowed
    +createProject()
    +acceptProject()
    +cancelProject()
    +submitWork()
    +approveWork()
    +claimPayment()
    +raiseDispute()
    +resolveDispute()
    +getTimeouts()
  }
  TrustEscrow "1" o-- "*" Project
  Project --> Status
```

## 6. Utilisation de l'application

L'interface s'adapte automatiquement au compte connecté. Il n'y a pas d'onglets par acteur : chaque compte voit
uniquement son espace et les actions qu'il est réellement autorisé à effectuer.

- **Accueil public** (`/`) : présentation du service, sans donnée de test.
- **Explorer** (`/explore`) : toutes les missions et le journal, en lecture seule, sans portefeuille.
- **Tableau de bord** (`/app`) : espace personnel filtré selon le rôle.
  - section *Client* : créer une mission et suivre les missions financées ;
  - section *Freelance* : missions désignées, acceptation, soumission ;
  - section *Arbitrage* : litiges à trancher (uniquement pour l'arbitre) ;
  - activité récente liée à vos missions.
- **Détail d'une mission** (`/app/mission/:id`) : cycle de vie complet et actions autorisées.

### Scénarios de démonstration (soutenance)

| Scénario | Étapes |
| --- | --- |
| **A. Paiement réussi** | Alice connectée crée une mission de 1 ETH pour Bob. Bob se connecte : la mission apparaît dans « Missions à réaliser », il accepte puis soumet. Alice se reconnecte et valide : Bob reçoit 1 ETH. |
| **B. Permissions** | Alice crée une mission pour Bob. Charlie se connecte : la mission n'apparaît ni dans son espace client ni dans son espace freelance, et aucune action ne lui est proposée. Le contrat refuserait de toute façon l'appel (`onlyFreelancer`). Pour montrer le rejet on-chain, utilisez `npm run demo` ou Remix. |
| **C. Litige** | Bob soumet le travail. Alice ouvre un litige depuis la mission. L'arbitre se connecte : le litige apparaît dans « Litiges à trancher » et il peut rembourser le client ou payer le freelance. |
| **D. Délai de validation** | Bob soumet le travail puis le client reste silencieux. Après 7 jours, Bob peut réclamer le paiement via `claimPayment`. En local, le délai est simulé par `npm run demo` (`evm_increaseTime`). |

### En ligne de commande (preuve reproductible)

```bash
npm run demo                 # scénarios A, B, C et D
SCENARIO=D npm run demo      # un seul scénario (Windows PowerShell : $env:SCENARIO="D"; npm run demo)
```

## 7. Le contrat en bref

Machine à états : `Created → Accepted → Submitted → Completed`, avec les sorties `Cancelled` (avant acceptation),
`Disputed → Completed | Refunded`, et deux issues de délai : le client peut ouvrir un litige en `Accepted` si le freelance
ne soumet rien après 7 jours ; le freelance peut réclamer le paiement en `Submitted` si le client ne valide pas après
7 jours. `Completed`, `Refunded` et `Cancelled` sont terminaux.

| Fonction | Qui | État requis | Effet |
| --- | --- | --- | --- |
| `createProject(freelancer, description)` payable | tout compte (devient client) | n/a | dépose les ETH, état `Created` |
| `acceptProject(id)` | freelance désigné | `Created` | `Accepted`, enregistre `acceptedAt` |
| `cancelProject(id)` | client | `Created` | rembourse, `Cancelled` |
| `submitWork(id, deliveryURI)` | freelance désigné | `Accepted` | `Submitted`, enregistre `submittedAt` |
| `approveWork(id)` | client | `Submitted` | paie le freelance, `Completed` |
| `claimPayment(id)` | freelance désigné | `Submitted` après 7 jours | paie le freelance, `Completed` |
| `raiseDispute(id, reason)` | client ou freelance | `Submitted` ; ou client seul en `Accepted` après 7 jours | `Disputed` |
| `resolveDispute(id, payFreelancer)` | arbitre | `Disputed` | paie le freelance (`Completed`) ou rembourse (`Refunded`) |

Les délais sont des constantes publiques (`SUBMISSION_TIMEOUT`, `APPROVAL_TIMEOUT`, 7 jours) et sont exposés en lecture
par `getTimeouts()` pour que l'interface affiche les bons messages.

Événements : `ProjectCreated`, `ProjectAccepted`, `WorkSubmitted`, `DisputeRaised`, `DisputeResolved`,
`PaymentReleased`, `PaymentClaimed`, `ProjectRefunded`, `ProjectCancelled`.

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
| RM08 litige client ou freelance | `raiseDispute` (`Submitted`, ou `Accepted` pour le client après le délai) | raiseDispute |
| RM09 arbitre seul | `onlyArbitrator` | resolveDispute |
| RM10 états terminaux | `inStatus` sur chaque fonction | tests « 2e annulation », « résoudre deux fois » |
| RM11 fonds retirés selon les règles | aucun `receive`/`fallback`, aucune fonction de retrait libre | « refuse les ETH envoyés directement » |
| RM12 délai de soumission | `acceptedAt + SUBMISSION_TIMEOUT` dans `raiseDispute` | « rejette un litige client avant le délai », « ... après le délai » |
| RM13 délai de validation | `submittedAt + APPROVAL_TIMEOUT` dans `claimPayment` | tests `claimPayment` |
| Bornes de saisie | longueurs maximales description 280, URI 512, motif 280 | tests « trop long » et « longueur maximale » |

Ajouts au cahier des charges : l'arbitre ne peut pas être client ni freelance d'une mission (conflit d'intérêts), et les
délais de soumission/validation évitent qu'une partie silencieuse bloque indéfiniment les fonds.

## 8. Sécurité

- Pattern **Checks-Effects-Interactions** : l'état est modifié avant tout transfert d'ETH.
- `ReentrancyGuard` (OpenZeppelin) sur les fonctions qui envoient des ETH.
- Transfert par `call` avec vérification du résultat (`Transfer failed`).
- **Comptabilité interne** : `totalEscrowed` est mis à jour à chaque dépôt, paiement, remboursement ou annulation.
  `totalLocked()` ne dépend pas du solde réel, donc des ETH forcés dans le contrat ne faussent pas les comptes.
- **Bornes de saisie** : description ≤ 280 caractères, référence de livraison ≤ 512, motif de litige ≤ 280.
- **Délais** : 7 jours pour la soumission, 7 jours pour la validation ; ils évitent les blocages unilatéraux.
- Aucune donnée personnelle ni fichier sur la chaîne : seulement une description courte et une référence de livraison (`deliveryURI`).
- Comptes et fonds de test uniquement. Le fichier `.env` est ignoré par Git.

## 9. Structure du dépôt

```
TrustEscrow/
├── contracts/
│   ├── TrustEscrow.sol          contrat principal
│   └── mocks/MockActor.sol      contrat de test (réentrance, refus d'ETH)
├── tests/TrustEscrow.test.js    tests Hardhat / Chai
├── scripts/
│   ├── deploy.js                déploiement + export ABI vers le frontend
│   └── demo.js                  scénarios A, B, C, D en ligne de commande
├── frontend/                    React + Vite + Ethers.js + React Router
│   └── src/
│       ├── services/blockchain.js   MetaMask, lecture/écriture, erreurs traduites
│       ├── hooks/                   useWallet, useEscrowData, useTransaction, useToast
│       ├── components/              Navbar, ProjectCard, StatusBadge, Lifecycle, EventLog, Toast,
│       │                            NewMissionForm, ConnectPrompt, ProjectDetails, ContractInfo,
│       │                            AddressChip
│       ├── pages/                   Landing, Explore, Dashboard, MissionDetail
│       └── contracts/TrustEscrow.json  adresse + ABI (généré par deploy.js)
├── docs/                        diagrammes et documentation détaillée
├── .github/workflows/ci.yml     compile + tests contrats et build frontend
├── hardhat.config.js
└── .env.example                 variables Sepolia (optionnel)
```

## 10. Remix (alternative sans Hardhat)

1. Ouvrez https://remix.ethereum.org et copiez `contracts/TrustEscrow.sol` (l'import `@openzeppelin/contracts/...` est résolu automatiquement).
2. Compilateur 0.8.24, environnement **Remix VM**.
3. Déployez `TrustEscrow` avec, comme argument du constructeur, l'adresse du premier compte (l'arbitre).
4. Utilisez la liste « Account » pour jouer Alice, Bob et Charlie ; renseignez « Value » en ETH pour `createProject`.

## 11. Testnet public (optionnel)

Copiez `.env.example` vers `.env`, renseignez `SEPOLIA_RPC_URL` et la clé d'un compte de test dédié, puis `npm run deploy:sepolia`.
Pour le frontend, définissez `VITE_RPC_URL` avec la même URL RPC.

## 12. Limites et perspectives

- L'arbitre est une adresse unique fixée au déploiement : la résolution des litiges est centralisée et il faut lui faire confiance.
- Le contrat ne peut pas juger la qualité du travail ; il applique des règles, il ne vérifie pas la vérité de la livraison.
- Les délais évitent le blocage unilatéral, mais le freelance doit réclamer lui-même son paiement (`claimPayment`) ; il n'y a pas de libération automatique sans transaction.
- Si l'adresse d'un freelance est un contrat qui refuse les ETH, le paiement échoue ; il reste le litige pour débloquer les fonds.
- Frais de gas à chaque opération ; description et motifs de litige visibles publiquement.
- Une adresse mal saisie à la création désigne un mauvais freelance : le client peut seulement annuler avant acceptation.

Améliorations possibles (hors périmètre de ce prototype) :

- **Libération automatique par un keeper** : un service déclencherait `claimPayment` après l'échéance, sans action du freelance.
- **Jalons (milestones)** : plusieurs paiements pour une même mission.
- **Paiements en stablecoin** (ERC-20, ex. USDC) en plus de l'ETH, si le besoin est confirmé.
- **Arbitrage décentralisé** : plusieurs arbitres, staking et appel des décisions.
- **Preuves de litige** : hash IPFS des échanges joints à la mission.
- **Métadonnées et indexation** : indexeur (The Graph) et abonnements aux événements pour des mises à jour temps réel.

Voir `docs/README.md` pour la documentation détaillée et les diagrammes.

### Dépôts d'arbitrage

- Alice envoie `paiement du projet + 0.025 ETH` à la création.
- Bob envoie exactement `0.025 ETH` avec `acceptProject` avant l'échéance de sept jours.
- Sans litige, les deux dépôts sont crédités au retrait des parties.
- Avec litige, la réserve de `0.05 ETH` est consommée séparément du paiement escrow.
- Cinq jurés peuvent être sélectionnés, voter avec commit/reveal, puis recevoir jusqu'à `0.01 ETH` chacun via les soldes de retrait.
- Les montants non distribués sont rendus aux parties. La sélection locale n'est pas une solution de hasard vérifiable prête pour la production.

### Délai d'acceptation

- `acceptanceDeadline = block.timestamp + 7 days`.
- Accepter à l'échéance ou après est refusé.
- `refundUnacceptedProject(id)` est permissionless après l'échéance.
- Alice peut annuler avant acceptation avec `cancelProject(id)`.

- L'arbitre reste une adresse unique fixée au déploiement : la résolution des litiges est centralisée et il faut lui faire confiance.
