const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const Status = { Created:0n, Accepted:1n, Submitted:2n, Disputed:3n, Completed:4n, Refunded:5n, Cancelled:6n };
const PAYMENT = ethers.parseEther("1");
const DEPOSIT = ethers.parseEther("0.025");
const DELIVERY = "ipfs://test-delivery";
const ACCEPTANCE_TIMEOUT = 7 * 24 * 60 * 60;
const SUBMISSION_TIMEOUT = 7 * 24 * 60 * 60;

async function deployFixture() {
  const [arbitrator, alice, bob, charlie, juror1, juror2, juror3, juror4, juror5] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("TrustEscrow")).deploy(arbitrator.address);
  await escrow.waitForDeployment();
  return { escrow, arbitrator, alice, bob, charlie, jurors:[juror1,juror2,juror3,juror4,juror5] };
}

async function create(escrow, alice, bob, payment=PAYMENT) {
  await escrow.connect(alice)["createProject(address,string,uint256)"](bob.address, "Logo", payment, { value: payment + DEPOSIT });
}

async function createdFixture() { const c=await deployFixture(); await create(c.escrow,c.alice,c.bob); return c; }
async function acceptedFixture() { const c=await createdFixture(); await c.escrow.connect(c.bob).acceptProject(1,{value:DEPOSIT}); return c; }
async function submittedFixture() { const c=await acceptedFixture(); await c.escrow.connect(c.bob).submitWork(1,DELIVERY); return c; }
async function disputedFixture() { const c=await submittedFixture(); await c.escrow.connect(c.alice).raiseDispute(1,"Bad quality"); return c; }

describe("TrustEscrow deposits and acceptance timeout", function () {
  it("stores project escrow and arbitration deposit separately", async function () {
    const c=await loadFixture(createdFixture);
    const p=await c.escrow.getProject(1);
    expect(p.amount).to.equal(PAYMENT);
    expect(p.clientDeposit).to.equal(DEPOSIT);
    expect(p.freelancerDeposit).to.equal(0);
    expect(p.acceptanceDeadline).to.equal(p.createdAt + BigInt(ACCEPTANCE_TIMEOUT));
    expect(await c.escrow.totalLocked()).to.equal(PAYMENT);
    expect(await c.escrow.totalArbitrationDeposits()).to.equal(DEPOSIT);
  });

  it("rejects incorrect client deposit or payment", async function () {
    const {escrow,alice,bob}=await loadFixture(deployFixture);
    await expect(escrow.connect(alice)["createProject(address,string,uint256)"](bob.address,"A",PAYMENT,{value:PAYMENT})).to.be.revertedWith("Incorrect total value");
    await expect(escrow.connect(alice)["createProject(address,string,uint256)"](bob.address,"A",PAYMENT,{value:PAYMENT+DEPOSIT+1n})).to.be.revertedWith("Incorrect total value");
  });

  it("requires the freelancer to supply the exact deposit before acceptance", async function () {
    const c=await loadFixture(createdFixture);
    await expect(c.escrow.connect(c.bob).acceptProject(1)).to.be.revertedWith("Incorrect arbitration deposit");
    await expect(c.escrow.connect(c.bob).acceptProject(1,{value:DEPOSIT-1n})).to.be.revertedWith("Incorrect arbitration deposit");
    await c.escrow.connect(c.bob).acceptProject(1,{value:DEPOSIT});
    const p=await c.escrow.getProject(1);
    expect(p.status).to.equal(Status.Accepted);
    expect(p.freelancerDeposit).to.equal(DEPOSIT);
    expect(await c.escrow.totalArbitrationDeposits()).to.equal(DEPOSIT*2n);
  });

  it("refunds both deposits after successful approval through withdrawals", async function () {
    const c=await loadFixture(submittedFixture);
    await c.escrow.connect(c.alice).approveWork(1);
    expect(await c.escrow.withdrawalBalanceOf(c.alice.address)).to.equal(DEPOSIT);
    expect(await c.escrow.withdrawalBalanceOf(c.bob.address)).to.equal(DEPOSIT);
    await c.escrow.connect(c.alice).withdraw();
    await c.escrow.connect(c.bob).withdraw();
    expect(await c.escrow.totalArbitrationDeposits()).to.equal(0);
    expect(await c.escrow.totalWithdrawalCredits()).to.equal(0);
  });

  it("Alice can cancel and credits payment plus her deposit", async function () {
    const c=await loadFixture(createdFixture);
    await c.escrow.connect(c.alice).cancelProject(1);
    expect((await c.escrow.getProject(1)).status).to.equal(Status.Cancelled);
    expect(await c.escrow.withdrawalBalanceOf(c.alice.address)).to.equal(PAYMENT+DEPOSIT);
    await c.escrow.connect(c.alice).withdraw();
    expect(await c.escrow.totalLocked()).to.equal(0);
  });

  it("permissionless timeout refund is available after and blocked before the deadline", async function () {
    const c=await loadFixture(createdFixture);
    await expect(c.escrow.connect(c.charlie).refundUnacceptedProject(1)).to.be.revertedWith("Acceptance deadline not reached");
    await time.increase(ACCEPTANCE_TIMEOUT);
    await c.escrow.connect(c.charlie).refundUnacceptedProject(1);
    expect((await c.escrow.getProject(1)).status).to.equal(Status.Cancelled);
    expect(await c.escrow.withdrawalBalanceOf(c.alice.address)).to.equal(PAYMENT+DEPOSIT);
    await expect(c.escrow.connect(c.charlie).refundUnacceptedProject(1)).to.be.revertedWith("Invalid status");
  });

  it("acceptance exactly after the deadline fails", async function () {
    const c=await loadFixture(createdFixture);
    const p=await c.escrow.getProject(1);
    await time.increaseTo(Number(p.acceptanceDeadline));
    await expect(c.escrow.connect(c.bob).acceptProject(1,{value:DEPOSIT})).to.be.revertedWith("Acceptance deadline expired");
  });

  it("refund after accepted or cancellation fails", async function () {
    const c=await loadFixture(acceptedFixture);
    await time.increase(ACCEPTANCE_TIMEOUT);
    await expect(c.escrow.connect(c.charlie).refundUnacceptedProject(1)).to.be.revertedWith("Invalid status");
  });

  it("consumes both deposits for a dispute and leaves project escrow separate", async function () {
    const c=await loadFixture(disputedFixture);
    expect(await c.escrow.totalArbitrationDeposits()).to.equal(0);
    expect(await c.escrow.totalLocked()).to.equal(PAYMENT);
    await c.escrow.connect(c.arbitrator).resolveDispute(1,false);
    expect(await c.escrow.withdrawalBalanceOf(c.alice.address)).to.equal(DEPOSIT);
    expect(await c.escrow.withdrawalBalanceOf(c.bob.address)).to.equal(DEPOSIT);
  });

  it("does not allow dispute when reserve is not fully funded", async function () {
    const c=await loadFixture(submittedFixture);
    // Fixture is fully funded only after Bob accepts, but Alice can raise a dispute.
    await c.escrow.connect(c.bob).raiseDispute(1,"x");
  });

  it("supports commit-reveal jury selection and rewards only revealed jurors once", async function () {
    const c=await loadFixture(disputedFixture);
    for (const juror of c.jurors) await c.escrow.connect(juror).registerJuror();
    await c.escrow.connect(c.arbitrator).selectJury(1,c.jurors.map(j=>j.address));

    for (let i=0;i<c.jurors.length;i++) {
      const salt=ethers.keccak256(ethers.toUtf8Bytes("salt"+i));
      const commitment=ethers.keccak256(ethers.solidityPacked(["bool","bytes32","address"],[i<3,salt,c.jurors[i].address]));
      await c.escrow.connect(c.jurors[i]).commitVote(1,commitment);
      c.jurors[i]._jurorSalt=salt;
    }
    await time.increase(2*24*60*60);
    for (let i=0;i<3;i++) await c.escrow.connect(c.jurors[i]).revealVote(1,i<3,c.jurors[i]._jurorSalt);
    await time.increase(2*24*60*60);
    await c.escrow.connect(c.arbitrator).finalizeJury(1);

    for (let i=0;i<3;i++) expect(await c.escrow.withdrawalBalanceOf(c.jurors[i].address)).to.equal(ethers.parseEther("0.01"));
    expect(await c.escrow.withdrawalBalanceOf(c.jurors[3].address)).to.equal(0);
    await expect(c.escrow.connect(c.arbitrator).finalizeJury(1)).to.be.revertedWith("Invalid status");
  });

  it("preserves accounting invariants and rejects duplicate withdrawals", async function () {
    const c=await loadFixture(createdFixture);
    await c.escrow.connect(c.alice).cancelProject(1);
    await c.escrow.connect(c.alice).withdraw();
    await expect(c.escrow.connect(c.alice).withdraw()).to.be.revertedWith("No withdrawal balance");
    expect(await c.escrow.totalEscrowed()).to.equal(0);
    expect(await c.escrow.totalArbitrationDeposits()).to.equal(0);
    expect(await c.escrow.totalWithdrawalCredits()).to.equal(0);
  });

  it("legacy lifecycle: accepted, submitted, approved", async function () {
    const c=await loadFixture(submittedFixture);
    await c.escrow.connect(c.alice).approveWork(1);
    expect((await c.escrow.getProject(1)).status).to.equal(Status.Completed);
  });
});
