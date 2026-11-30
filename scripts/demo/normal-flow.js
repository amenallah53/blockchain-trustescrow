const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const PAYMENT = hre.ethers.parseEther("1");
const DEPOSIT = hre.ethers.parseEther("0.025");
const STATUS = ["Created", "Accepted", "Submitted", "Disputed", "Completed", "Refunded", "Cancelled"];
const eth = (v) => hre.ethers.formatEther(v);

async function deployedContract() {
  const file = path.join(__dirname, "..", "..", "frontend", "src", "contracts", "TrustEscrow.json");
  if (!fs.existsSync(file)) throw new Error("Run npm run deploy:local first");
  const deployment = JSON.parse(fs.readFileSync(file, "utf8"));
  return hre.ethers.getContractAt("TrustEscrow", deployment.address);
}

async function tx(label, promise) {
  const transaction = await promise;
  const receipt = await transaction.wait();
  console.log(`✓ ${label} | tx ${receipt.hash}`);
  return receipt;
}

async function main() {
  const [, alice, bob] = await hre.ethers.getSigners();
  // Signer indexes: #0 arbitrator, #1 Alice, #2 Bob in the existing local demo.
  const escrow = await deployedContract();

  console.log("=== Scenario A: Successful Mission ===");
  const aliceBefore = await hre.ethers.provider.getBalance(alice.address);
  const bobBefore = await hre.ethers.provider.getBalance(bob.address);
  console.log(`Initial Alice ${eth(aliceBefore)} ETH | Bob ${eth(bobBefore)} ETH`);
  console.log(`Initial escrow ${eth(await escrow.totalLocked())} ETH | reserve ${eth(await escrow.totalArbitrationDeposits())} ETH`);

  await tx("Alice creates website mission", escrow.connect(alice)["createProject(address,string,uint256)"](
    bob.address, "Develop a responsive company website", PAYMENT, { value: PAYMENT + DEPOSIT }
  ));
  const id = await escrow.projectCounter();
  let project = await escrow.getProject(id);
  if (project.amount !== PAYMENT || project.status !== 0n) throw new Error("Creation verification failed");

  await tx("Bob accepts and deposits arbitration ETH", escrow.connect(bob).acceptProject(id, { value: DEPOSIT }));
  project = await escrow.getProject(id);
  if (project.status !== 1n || project.freelancerDeposit !== DEPOSIT) throw new Error("Acceptance verification failed");

  await tx("Bob submits demo delivery evidence", escrow.connect(bob).submitWork(id, "ipfs://demo-responsive-company-website"));
  project = await escrow.getProject(id);
  if (project.status !== 2n) throw new Error("Submission verification failed");

  await tx("Alice approves the work", escrow.connect(alice).approveWork(id));
  await tx("Alice withdraws her returned arbitration deposit", escrow.connect(alice).withdraw());
  await tx("Bob withdraws his returned arbitration deposit", escrow.connect(bob).withdraw());

  project = await escrow.getProject(id);
  if (project.status !== 4n) throw new Error("Completion verification failed");
  if (await escrow.totalLocked() !== 0n) throw new Error("Escrow accounting is not zero");
  if (await escrow.totalArbitrationDeposits() !== 0n) throw new Error("Arbitration accounting is not zero");

  const aliceAfter = await hre.ethers.provider.getBalance(alice.address);
  const bobAfter = await hre.ethers.provider.getBalance(bob.address);
  console.log(`Final mission #${id}: ${STATUS[Number(project.status)]}`);
  console.log(`Final project escrow ${eth(await escrow.totalLocked())} ETH | reserve ${eth(await escrow.totalArbitrationDeposits())} ETH`);
  console.log(`Alice before ${eth(aliceBefore)} ETH, after ${eth(aliceAfter)} ETH`);
  console.log(`Bob before ${eth(bobBefore)} ETH, after ${eth(bobAfter)} ETH`);
  console.log("Scenario A complete: project paid to Bob; both deposits returned.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
