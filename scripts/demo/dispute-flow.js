const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const PAYMENT = hre.ethers.parseEther("1");
const DEPOSIT = hre.ethers.parseEther("0.025");
const REWARD = hre.ethers.parseEther("0.01");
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
  const [arbitrator, alice, bob, juror1, juror2, juror3, juror4, juror5] = await hre.ethers.getSigners();
  const escrow = await deployedContract();
  const jurors = [juror1, juror2, juror3, juror4, juror5];
  const voteForAlice = [false, false, false, true, true];

  console.log("=== Scenario B: Disputed Mission with Volunteer Jury ===");
  const before = {};
  for (const [name, signer] of [["Alice",alice],["Bob",bob],...jurors.map((j,i)=>[`Juror ${i+1}`,j])]) before[name] = await hre.ethers.provider.getBalance(signer.address);

  await tx("Alice creates website mission", escrow.connect(alice)["createProject(address,string,uint256)"](
    bob.address, "Develop a responsive company website", PAYMENT, { value: PAYMENT + DEPOSIT }
  ));
  const id = await escrow.projectCounter();
  await tx("Bob accepts and deposits arbitration ETH", escrow.connect(bob).acceptProject(id, { value: DEPOSIT }));
  await tx("Bob submits demo evidence", escrow.connect(bob).submitWork(id, "ipfs://demo-dispute-delivery"));

  let project = await escrow.getProject(id);
  if (project.status !== 2n) throw new Error("Submission verification failed");
  console.log("Alice claim: authentication and responsive layout requirements are missing.");
  console.log("Bob response: delivery is complete and the authentication feature was not agreed.");
  console.log("Evidence: project description + ipfs://demo-dispute-delivery");

  await tx("Alice raises dispute", escrow.connect(alice).raiseDispute(id, "The submitted website does not implement authentication and the agreed responsive layout."));
  project = await escrow.getProject(id);
  if (project.status !== 3n) throw new Error("Dispute verification failed");
  if (await escrow.totalArbitrationDeposits() !== 0n) throw new Error("Reserve should be consumed before jury reward distribution");

  for (const juror of jurors) {
    if (!(await escrow.registeredJurors(juror.address))) {
      await tx(`Register ${juror.address}`, escrow.connect(juror).registerJuror());
    } else {
      console.log(`✓ ${juror.address} already registered`);
    }
  }
  await tx("Arbitrator assigns deterministic local five-juror panel", escrow.connect(arbitrator).selectJury(id, jurors.map((j) => j.address)));
  console.log("Selected jurors:");
  jurors.forEach((j,i) => console.log(`  Juror ${i+1}: ${j.address}`));
  console.log("Assignment uses contract addresses and a deterministic local-demo order; it is not production VRF randomness.");

  for (let i=0;i<jurors.length;i++) {
    const juror=jurors[i];
    juror.demoSalt=hre.ethers.keccak256(hre.ethers.toUtf8Bytes(`poc-salt-${i+1}`));
    const commitment=hre.ethers.solidityPackedKeccak256(["bool","bytes32","address"],[voteForAlice[i],juror.demoSalt,juror.address]);
    await tx(`Juror ${i+1} commits vote`, escrow.connect(juror).commitVote(id, commitment));
  }

  await hre.network.provider.send("evm_increaseTime", [2*24*60*60]);
  await hre.network.provider.send("evm_mine");

  for (let i=0;i<jurors.length;i++) {
    await tx(`Juror ${i+1} reveals vote: ${voteForAlice[i] ? "Bob" : "Alice"}`, escrow.connect(jurors[i]).revealVote(id,voteForAlice[i],jurors[i].demoSalt));
  }

  await hre.network.provider.send("evm_increaseTime", [2*24*60*60]);
  await hre.network.provider.send("evm_mine");
  await tx("Arbitrator finalizes jury; Alice wins 3-2", escrow.connect(arbitrator).finalizeJury(id));

  project = await escrow.getProject(id);
  if (project.status !== 5n) throw new Error("Expected Refunded terminal state");
  if (await escrow.totalLocked() !== 0n) throw new Error("Escrow accounting is not zero");

  for (let i=0;i<jurors.length;i++) {
    const credit = await escrow.withdrawalBalanceOf(jurors[i].address);
    if (credit !== REWARD) throw new Error(`Juror ${i+1} reward verification failed`);
    await tx(`Juror ${i+1} withdraws reward`, escrow.connect(jurors[i]).withdraw());
  }

  console.log("Final tally: Alice 3 | Bob 2");
  console.log(`Final mission #${id}: ${STATUS[Number(project.status)]}`);
  console.log(`Project escrow ${eth(await escrow.totalLocked())} ETH | arbitration reserve ${eth(await escrow.totalArbitrationDeposits())} ETH`);

  for (const [name, signer] of [["Alice",alice],["Bob",bob],...jurors.map((j,i)=>[`Juror ${i+1}`,j])]) {
    const after=await hre.ethers.provider.getBalance(signer.address);
    console.log(`${name}: before ${eth(before[name])} ETH | after ${eth(after)} ETH`);
  }
  console.log("Scenario B complete: Alice received project payment; five jurors received 0.01 ETH each.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
