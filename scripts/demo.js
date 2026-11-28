// Rejoue en ligne de commande les 4 scénarios de la soutenance sur le contrat déployé.
//   SCENARIO=A|B|C|D|all  npm run demo      (par défaut : all)
// Comptes Hardhat : #0 arbitre, #1 Alice (client), #2 Bob (freelance), #3 Charlie (intrus)
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const STATUS = ["Created", "Accepted", "Submitted", "Disputed", "Completed", "Refunded", "Cancelled"];
const APPROVAL_TIMEOUT = 7 * 24 * 60 * 60;
const eth = (v) => hre.ethers.formatEther(v);

async function increaseTime(seconds) {
  await hre.network.provider.send("evm_increaseTime", [seconds]);
  await hre.network.provider.send("evm_mine");
}

function reason(err) {
  const msg = err.reason || err.shortMessage || err.message || String(err);
  const m = /reverted with reason string '(.*?)'/.exec(msg);
  return m ? m[1] : msg;
}

async function expectRevert(label, promise) {
  try {
    const tx = await promise;
    await tx.wait();
    console.log(`   ✗ ${label} : la transaction a réussi alors qu'elle devait être rejetée !`);
  } catch (err) {
    console.log(`   ✓ ${label} → REJETÉE : "${reason(err)}"`);
  }
}

async function step(label, promise) {
  const tx = await promise;
  const receipt = await tx.wait();
  console.log(`   ✓ ${label}  (gas: ${receipt.gasUsed})`);
  return receipt;
}

async function status(escrow, id) {
  const p = await escrow.getProject(id);
  console.log(`   ↳ Mission #${id} : ${STATUS[Number(p.status)]} | montant ${eth(p.amount)} ETH | contrat détient ${eth(await escrow.totalLocked())} ETH`);
}

async function scenarioA(escrow, alice, bob) {
  console.log("\n=== Scénario A : paiement réussi ===");
  const before = await hre.ethers.provider.getBalance(bob.address);
  await step("Alice crée une mission de 1 ETH pour Bob (dépôt)", escrow.connect(alice).createProject(bob.address, "Logo design", { value: hre.ethers.parseEther("1") }));
  const id = await escrow.projectCounter();
  await step("Bob accepte la mission", escrow.connect(bob).acceptProject(id));
  await step("Bob soumet le travail", escrow.connect(bob).submitWork(id, "ipfs://QmDemoDelivery"));
  await step("Alice valide la livraison", escrow.connect(alice).approveWork(id));
  await status(escrow, id);
  const after = await hre.ethers.provider.getBalance(bob.address);
  console.log(`   ↳ Solde de Bob : +${eth(after - before)} ETH (1 ETH reçu moins les frais de gas de ses propres transactions)`);
}

async function scenarioB(escrow, alice, bob, charlie) {
  console.log("\n=== Scénario B : accès non autorisé et entrées invalides ===");
  await step("Alice crée une mission de 0.5 ETH pour Bob", escrow.connect(alice).createProject(bob.address, "Landing page", { value: hre.ethers.parseEther("0.5") }));
  const id = await escrow.projectCounter();
  await expectRevert("Charlie tente d'accepter la mission", escrow.connect(charlie).acceptProject(id));
  await expectRevert("Alice tente de valider un travail non soumis", escrow.connect(alice).approveWork(id));
  await expectRevert("Alice crée une mission avec 0 ETH", escrow.connect(alice).createProject(bob.address, "Gratuit", { value: 0 }));
  await expectRevert("Alice se désigne elle-même comme freelance", escrow.connect(alice).createProject(alice.address, "Auto", { value: 1 }));
  await status(escrow, id);
  await step("Alice annule la mission et récupère ses fonds", escrow.connect(alice).cancelProject(id));
  await status(escrow, id);
}

async function scenarioC(escrow, arbitrator, alice, bob, charlie) {
  console.log("\n=== Scénario C : litige résolu par l'arbitre ===");
  await step("Alice crée une mission de 2 ETH pour Bob", escrow.connect(alice).createProject(bob.address, "Application mobile", { value: hre.ethers.parseEther("2") }));
  const id = await escrow.projectCounter();
  await step("Bob accepte", escrow.connect(bob).acceptProject(id));
  await step("Bob soumet le travail", escrow.connect(bob).submitWork(id, "https://example.com/livrable-incomplet"));
  await step("Alice ouvre un litige", escrow.connect(alice).raiseDispute(id, "Livrable incomplet"));
  await expectRevert("Charlie tente de trancher le litige", escrow.connect(charlie).resolveDispute(id, true));
  await expectRevert("Bob tente de se payer lui-même", escrow.connect(bob).resolveDispute(id, true));
  const before = await hre.ethers.provider.getBalance(alice.address);
  await step("L'arbitre décide de REMBOURSER Alice", escrow.connect(arbitrator).resolveDispute(id, false));
  await status(escrow, id);
  const after = await hre.ethers.provider.getBalance(alice.address);
  console.log(`   ↳ Alice a récupéré ${eth(after - before)} ETH`);
}

async function scenarioD(escrow, alice, bob) {
  console.log("\n=== Scénario D : paiement réclamé après le délai de validation ===");
  await step(
    "Alice crée une mission de 1 ETH pour Bob",
    escrow.connect(alice).createProject(bob.address, "Maintenance mensuelle", { value: hre.ethers.parseEther("1") })
  );
  const id = await escrow.projectCounter();
  await step("Bob accepte", escrow.connect(bob).acceptProject(id));
  await step("Bob soumet le travail", escrow.connect(bob).submitWork(id, "https://example.com/maintenance"));
  await expectRevert("Bob réclame le paiement avant le délai", escrow.connect(bob).claimPayment(id));
  await increaseTime(APPROVAL_TIMEOUT + 1);
  console.log("   ↳ Délai de validation écoulé (7 jours simulés)");
  const before = await hre.ethers.provider.getBalance(bob.address);
  await step("Bob réclame le paiement", escrow.connect(bob).claimPayment(id));
  await status(escrow, id);
  const after = await hre.ethers.provider.getBalance(bob.address);
  console.log(`   ↳ Solde de Bob : +${eth(after - before)} ETH (hors gas)`);
}

async function main() {
  const file = path.join(__dirname, "..", "frontend", "src", "contracts", "TrustEscrow.json");
  if (!fs.existsSync(file)) throw new Error("Déployez d'abord le contrat : npm run deploy:local");
  const { address } = JSON.parse(fs.readFileSync(file, "utf8"));

  const [arbitrator, alice, bob, charlie] = await hre.ethers.getSigners();
  const escrow = await hre.ethers.getContractAt("TrustEscrow", address);
  if ((await escrow.arbitrator()).toLowerCase() !== arbitrator.address.toLowerCase()) {
    throw new Error("Le compte #0 n'est pas l'arbitre de ce déploiement.");
  }

  const which = (process.env.SCENARIO || "all").toUpperCase();
  if (which === "A" || which === "ALL") await scenarioA(escrow, alice, bob);
  if (which === "B" || which === "ALL") await scenarioB(escrow, alice, bob, charlie);
  if (which === "C" || which === "ALL") await scenarioC(escrow, arbitrator, alice, bob, charlie);
  if (which === "D" || which === "ALL") await scenarioD(escrow, alice, bob);
  console.log("\nTerminé. Ouvrez le frontend pour voir les missions et le journal d'événements.");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
