# Documentation TrustEscrow

Documentation de conception du projet : cas d'utilisation, séquences, machine à états, architecture et modèle de données.
Les mêmes diagrammes figurent dans le [README principal](../README.md#5-conception-et-diagrammes).

## 1. Cas d'utilisation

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
  A --> UC7
  A --> UC8
```

Le client finance et valide, le freelance exécute, l'arbitre tranche les litiges. Un tiers n'a aucune action sur une mission
dont il n'est pas partie : la restriction est appliquée par le contrat (`onlyClient`, `onlyFreelancer`, `onlyArbitrator`) et
reflétée par l'interface, qui n'affiche que les actions autorisées.

## 2. Séquence — scénario normal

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
  C->>UI: Valide la livraison
  UI->>MM: approveWork(id)
  MM->>SC: approveWork(id)
  SC-->>F: Transfert des ETH (PaymentReleased)
```

## 3. Séquence — scénario de litige

```mermaid
%%{init: {'theme':'base','themeVariables':{'actorBkg':'#f6dcd8','actorBorder':'#a63a2e','actorTextColor':'#a63a2e','signalColor':'#a63a2e','signalTextColor':'#12201c','labelBoxBkgColor':'#f6e8d0','labelBoxBorderColor':'#a8650a','noteBkgColor':'#f6e8d0','noteBorderColor':'#a8650a','fontFamily':'Segoe UI, sans-serif'}}}%%
sequenceDiagram
  autonumber
  actor C as Client
  actor F as Freelance
  participant SC as TrustEscrow
  actor A as Arbitre

  Note over C,F: Travail soumis (statut Submitted)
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

## 4. Machine à états — cycle de vie d'une mission

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#dcebe6','primaryBorderColor':'#14584a','primaryTextColor':'#0e4237','lineColor':'#2c5b9a','fontFamily':'Segoe UI, sans-serif'}}}%%
stateDiagram-v2
  direction LR
  [*] --> Created: createProject + dépôt
  Created --> Accepted: acceptProject (freelance)
  Created --> Cancelled: cancelProject (client)
  Accepted --> Submitted: submitWork (freelance)
  Submitted --> Completed: approveWork (client)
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

| État | Signification |
| --- | --- |
| Created | Mission créée et fonds déposés |
| Accepted | Mission acceptée par le freelance |
| Submitted | Travail soumis |
| Disputed | Litige ouvert |
| Completed | Mission terminée et paiement libéré |
| Refunded | Client remboursé |
| Cancelled | Mission annulée avant acceptation |

`Completed`, `Refunded` et `Cancelled` sont terminaux.

## 5. Architecture technique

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

## 6. Modèle de données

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
    +createProject()
    +acceptProject()
    +cancelProject()
    +submitWork()
    +approveWork()
    +raiseDispute()
    +resolveDispute()
  }
  TrustEscrow "1" o-- "*" Project
  Project --> Status
```

## 7. Fichiers de conception

- `contracts/TrustEscrow.sol` — implémentation de la machine à états et des permissions.
- `tests/TrustEscrow.test.js` — validation de chaque règle métier RM01 à RM11.
- `frontend/src/services/blockchain.js` — connexion portefeuille, lecture/écriture, traduction des erreurs.
- `frontend/src/pages/` — Landing, Explore, Dashboard (adaptatif selon le rôle), MissionDetail.
