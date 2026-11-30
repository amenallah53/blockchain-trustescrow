# TrustEscrow — Proof of Concept demonstrations

## Objective

This PoC demonstrates two workflows entirely on the local Hardhat blockchain:

1. Successful mission: Alice funds the project and arbitration deposit, Bob accepts and submits, and Alice approves.
2. Disputed mission: Alice and Bob fund deposits, submit evidence, five volunteer jurors commit/reveal votes, and the jury result refunds or pays the project escrow.

The frontend reads contract state and events. It does not fabricate balances or transaction results.

## Software

- Node.js 18+
- Hardhat 2
- Solidity 0.8.24
- React/Vite
- MetaMask optional for the frontend presentation dashboard

## Start locally

Terminal 1:

```bash
npx hardhat node
```

Terminal 2:

```bash
npm run deploy:local
npm run frontend:dev
```

Open `http://localhost:5173/app/poc-dashboard`.

For a clean presentation, restart Hardhat node and redeploy before running a scenario. A single node can also demonstrate both scenarios using separate mission IDs.

## Scenario A — successful mission

```bash
npm run demo:normal
```

The script:

- Uses Alice account #1 and Bob account #2.
- Creates a 1 ETH project plus Alice's 0.025 ETH deposit.
- Makes Bob accept with 0.025 ETH.
- Submits `ipfs://demo-responsive-company-website`.
- Approves and withdraws both refundable deposits.
- Verifies `Completed`, escrow 0 ETH, and reserve 0 ETH.

## Scenario B — dispute and volunteer jury

```bash
npm run demo:dispute
```

The script:

- Uses Alice #1 and Bob #2.
- Uses jurors #3 through #7.
- Creates and submits the 1 ETH website mission.
- Raises a dispute.
- Registers and deterministically assigns five jurors.
- Executes commit/reveal for a 3–2 Alice majority.
- Calls `finalizeJury` only from the configured arbitrator.
- Withdraws the 0.01 ETH reward for each juror.
- Verifies `Refunded`, escrow 0 ETH, and project payment returned to Alice.

Juror assignment is deterministic account ordering for this local PoC, not production-grade verifiable randomness.

## Identité des comptes

| Identity | Hardhat account | Role |
|---|---:|---|
| Alice | #1 | Client |
| Bob | #2 | Freelancer |
| Juror 1 | #3 | Volunteer juror |
| Juror 2 | #4 | Volunteer juror |
| Juror 3 | #5 | Volunteer juror |
| Juror 4 | #6 | Volunteer juror |
| Juror 5 | #7 | Volunteer juror |
| Arbitrator | #0 | Demo arbitrator/finalizer |

## Presentation script

### Scenario A

1. Show the dashboard and initial balances.
2. Run the normal scenario.
3. Explain that Alice sends payment and deposit separately.
4. Point out Bob's 0.025 ETH acceptance deposit.
5. Show submission and approval transactions.
6. Explain that approval credits both refunds, while the project payment is sent directly to Bob.

### Scenario B

1. Run the dispute scenario after a clean redeployment, or explain that it is a separate mission ID.
2. Show the two deposits creating the 0.05 ETH reserve.
3. Read Alice's claim and Bob's response.
4. Explain commitment hiding before reveals.
5. Reveal three Alice votes and two Bob votes.
6. Explain `finalizeJury` and the 0.01 ETH reward each.
7. Show Alice receiving the project payment and all juror withdrawal balances.

## Comparison

| Aspect | Normal scenario | Dispute scenario |
|---|---|---|
| Project payment | Released to Bob | Refunded to Alice |
| Arbitration deposits | Refunded through withdrawal credits | Consumed as the reserve |
| Jury | None | Five commit/reveal jurors |
| Juror rewards | None | 0.01 ETH each in this PoC |
| Final state | `Completed` | `Refunded` |

## Known limitations

- Jury assignment is deterministic local-demo ordering, not VRF or verifiable randomness.
- The frontend dashboard is a presentation view of real contract state, not a juror MetaMask voting console.
- The dashboard does not execute the demo scripts; the scripts interact with the real contract, and the page refreshes contract state.
- The configured arbitrator performs `selectJury` and `finalizeJury`; volunteer participation itself is decentralized only at the local voting layer.
- Restart the local node and redeploy for a completely isolated demonstration.
