const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const Status = {
  Created: 0n,
  Accepted: 1n,
  Submitted: 2n,
  Disputed: 3n,
  Completed: 4n,
  Refunded: 5n,
  Cancelled: 6n,
};

const ONE_ETH = ethers.parseEther("1");
const DELIVERY = "ipfs://QmTestDelivery";

const SUBMISSION_TIMEOUT = 7 * 24 * 60 * 60;
const APPROVAL_TIMEOUT = 7 * 24 * 60 * 60;
const MAX_DESCRIPTION_LENGTH = 280;
const MAX_URI_LENGTH = 512;
const MAX_REASON_LENGTH = 280;

async function deployFixture() {
  // Comptes de test : arbitre, Alice (client), Bob (freelance), Charlie (intrus)
  const [arbitrator, alice, bob, charlie] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("TrustEscrow")).deploy(arbitrator.address);
  await escrow.waitForDeployment();
  return { escrow, arbitrator, alice, bob, charlie };
}

async function createdFixture() {
  const ctx = await deployFixture();
  await ctx.escrow.connect(ctx.alice).createProject(ctx.bob.address, "Logo design", { value: ONE_ETH });
  return ctx; // projet #1 en état Created
}

async function acceptedFixture() {
  const ctx = await createdFixture();
  await ctx.escrow.connect(ctx.bob).acceptProject(1);
  return ctx;
}

async function submittedFixture() {
  const ctx = await acceptedFixture();
  await ctx.escrow.connect(ctx.bob).submitWork(1, DELIVERY);
  return ctx;
}

async function disputedFixture() {
  const ctx = await submittedFixture();
  await ctx.escrow.connect(ctx.alice).raiseDispute(1, "Not what we agreed");
  return ctx;
}

describe("TrustEscrow", function () {
  // ------------------------------------------------------------------
  describe("Déploiement", function () {
    it("enregistre l'arbitre et démarre le compteur à 0", async function () {
      const { escrow, arbitrator } = await loadFixture(deployFixture);
      expect(await escrow.arbitrator()).to.equal(arbitrator.address);
      expect(await escrow.projectCounter()).to.equal(0n);
    });

    it("rejette une adresse d'arbitre nulle", async function () {
      const factory = await ethers.getContractFactory("TrustEscrow");
      await expect(factory.deploy(ethers.ZeroAddress)).to.be.revertedWith("Invalid arbitrator");
    });

    it("refuse les ETH envoyés directement au contrat", async function () {
      const { escrow, alice } = await loadFixture(deployFixture);
      await expect(alice.sendTransaction({ to: await escrow.getAddress(), value: ONE_ETH })).to.be.reverted;
    });
  });

  // ------------------------------------------------------------------
  describe("createProject (RM01, RM02, RM03)", function () {
    it("crée une mission, bloque les fonds et émet ProjectCreated", async function () {
      const { escrow, alice, bob } = await loadFixture(deployFixture);

      await expect(escrow.connect(alice).createProject(bob.address, "Logo design", { value: ONE_ETH }))
        .to.emit(escrow, "ProjectCreated")
        .withArgs(1, alice.address, bob.address, ONE_ETH, "Logo design");

      const p = await escrow.getProject(1);
      expect(p.client).to.equal(alice.address);
      expect(p.freelancer).to.equal(bob.address);
      expect(p.amount).to.equal(ONE_ETH);
      expect(p.status).to.equal(Status.Created);
      expect(p.deliveryURI).to.equal("");
      expect(await escrow.totalLocked()).to.equal(ONE_ETH);
      expect(await escrow.getProjectsByClient(alice.address)).to.deep.equal([1n]);
      expect(await escrow.getProjectsByFreelancer(bob.address)).to.deep.equal([1n]);
    });

    it("incrémente les identifiants", async function () {
      const { escrow, alice, bob } = await loadFixture(deployFixture);
      await escrow.connect(alice).createProject(bob.address, "A", { value: 1 });
      await escrow.connect(alice).createProject(bob.address, "B", { value: 2 });
      expect(await escrow.projectCounter()).to.equal(2n);
      expect((await escrow.getProject(2)).description).to.equal("B");
    });

    it("rejette un montant nul (RM02)", async function () {
      const { escrow, alice, bob } = await loadFixture(deployFixture);
      await expect(escrow.connect(alice).createProject(bob.address, "X", { value: 0 })).to.be.revertedWith(
        "Amount must be greater than 0"
      );
    });

    it("rejette client == freelance (RM03)", async function () {
      const { escrow, alice } = await loadFixture(deployFixture);
      await expect(escrow.connect(alice).createProject(alice.address, "X", { value: 1 })).to.be.revertedWith(
        "Client cannot be freelancer"
      );
    });

    it("rejette une adresse de freelance nulle", async function () {
      const { escrow, alice } = await loadFixture(deployFixture);
      await expect(escrow.connect(alice).createProject(ethers.ZeroAddress, "X", { value: 1 })).to.be.revertedWith(
        "Invalid freelancer address"
      );
    });

    it("rejette une description vide", async function () {
      const { escrow, alice, bob } = await loadFixture(deployFixture);
      await expect(escrow.connect(alice).createProject(bob.address, "", { value: 1 })).to.be.revertedWith(
        "Description required"
      );
    });

    it("rejette une description trop longue", async function () {
      const { escrow, alice, bob } = await loadFixture(deployFixture);
      const description = "a".repeat(MAX_DESCRIPTION_LENGTH + 1);
      await expect(escrow.connect(alice).createProject(bob.address, description, { value: 1 })).to.be.revertedWith(
        "Description too long"
      );
    });

    it("accepte une description à la longueur maximale", async function () {
      const { escrow, alice, bob } = await loadFixture(deployFixture);
      const description = "a".repeat(MAX_DESCRIPTION_LENGTH);
      await escrow.connect(alice).createProject(bob.address, description, { value: 1 });
      expect((await escrow.getProject(1)).description).to.equal(description);
    });

    it("interdit à l'arbitre d'être client ou freelance", async function () {
      const { escrow, arbitrator, alice, bob } = await loadFixture(deployFixture);
      await expect(escrow.connect(arbitrator).createProject(bob.address, "X", { value: 1 })).to.be.revertedWith(
        "Arbitrator cannot be a party"
      );
      await expect(escrow.connect(alice).createProject(arbitrator.address, "X", { value: 1 })).to.be.revertedWith(
        "Arbitrator cannot be a party"
      );
    });
  });

  // ------------------------------------------------------------------
  describe("acceptProject (RM04)", function () {
    it("le freelance désigné accepte (scénario réussi)", async function () {
      const { escrow, bob } = await loadFixture(createdFixture);
      await expect(escrow.connect(bob).acceptProject(1)).to.emit(escrow, "ProjectAccepted").withArgs(1, bob.address);
      expect((await escrow.getProject(1)).status).to.equal(Status.Accepted);
    });

    it("rejette un intrus (Scénario B - accès non autorisé)", async function () {
      const { escrow, charlie } = await loadFixture(createdFixture);
      await expect(escrow.connect(charlie).acceptProject(1)).to.be.revertedWith("Only designated freelancer");
    });

    it("rejette le client et l'arbitre", async function () {
      const { escrow, alice, arbitrator } = await loadFixture(createdFixture);
      await expect(escrow.connect(alice).acceptProject(1)).to.be.revertedWith("Only designated freelancer");
      await expect(escrow.connect(arbitrator).acceptProject(1)).to.be.revertedWith("Only designated freelancer");
    });

    it("rejette une double acceptation", async function () {
      const { escrow, bob } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(bob).acceptProject(1)).to.be.revertedWith("Invalid status");
    });

    it("rejette un id inexistant (0 ou trop grand)", async function () {
      const { escrow, bob } = await loadFixture(createdFixture);
      await expect(escrow.connect(bob).acceptProject(0)).to.be.revertedWith("Project does not exist");
      await expect(escrow.connect(bob).acceptProject(99)).to.be.revertedWith("Project does not exist");
    });
  });

  // ------------------------------------------------------------------
  describe("cancelProject", function () {
    it("le client annule et récupère ses fonds", async function () {
      const { escrow, alice } = await loadFixture(createdFixture);
      await expect(escrow.connect(alice).cancelProject(1)).to.changeEtherBalances(
        [alice, escrow],
        [ONE_ETH, -ONE_ETH]
      );
      expect((await escrow.getProject(1)).status).to.equal(Status.Cancelled);
    });

    it("émet ProjectCancelled", async function () {
      const { escrow, alice } = await loadFixture(createdFixture);
      await expect(escrow.connect(alice).cancelProject(1))
        .to.emit(escrow, "ProjectCancelled")
        .withArgs(1, alice.address, ONE_ETH);
    });

    it("rejette un non-client", async function () {
      const { escrow, bob, charlie } = await loadFixture(createdFixture);
      await expect(escrow.connect(bob).cancelProject(1)).to.be.revertedWith("Only client");
      await expect(escrow.connect(charlie).cancelProject(1)).to.be.revertedWith("Only client");
    });

    it("rejette l'annulation après acceptation", async function () {
      const { escrow, alice } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(alice).cancelProject(1)).to.be.revertedWith("Invalid status");
    });

    it("rejette une 2e annulation (état terminal, RM10)", async function () {
      const { escrow, alice } = await loadFixture(createdFixture);
      await escrow.connect(alice).cancelProject(1);
      await expect(escrow.connect(alice).cancelProject(1)).to.be.revertedWith("Invalid status");
    });

    it("une mission annulée ne peut plus être acceptée (RM10)", async function () {
      const { escrow, alice, bob } = await loadFixture(createdFixture);
      await escrow.connect(alice).cancelProject(1);
      await expect(escrow.connect(bob).acceptProject(1)).to.be.revertedWith("Invalid status");
    });
  });

  // ------------------------------------------------------------------
  describe("submitWork (RM05)", function () {
    it("le freelance soumet et l'événement est émis", async function () {
      const { escrow, bob } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(bob).submitWork(1, DELIVERY))
        .to.emit(escrow, "WorkSubmitted")
        .withArgs(1, bob.address, DELIVERY);
      const p = await escrow.getProject(1);
      expect(p.status).to.equal(Status.Submitted);
      expect(p.deliveryURI).to.equal(DELIVERY);
    });

    it("rejette un non-freelance", async function () {
      const { escrow, alice, charlie } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(alice).submitWork(1, DELIVERY)).to.be.revertedWith("Only designated freelancer");
      await expect(escrow.connect(charlie).submitWork(1, DELIVERY)).to.be.revertedWith("Only designated freelancer");
    });

    it("rejette une soumission avant acceptation", async function () {
      const { escrow, bob } = await loadFixture(createdFixture);
      await expect(escrow.connect(bob).submitWork(1, DELIVERY)).to.be.revertedWith("Invalid status");
    });

    it("rejette une référence de livraison vide", async function () {
      const { escrow, bob } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(bob).submitWork(1, "")).to.be.revertedWith("Delivery URI required");
    });

    it("rejette une référence de livraison trop longue", async function () {
      const { escrow, bob } = await loadFixture(acceptedFixture);
      const uri = "a".repeat(MAX_URI_LENGTH + 1);
      await expect(escrow.connect(bob).submitWork(1, uri)).to.be.revertedWith("Delivery URI too long");
    });

    it("accepte une référence de livraison à la longueur maximale", async function () {
      const { escrow, bob } = await loadFixture(acceptedFixture);
      const uri = "a".repeat(MAX_URI_LENGTH);
      await escrow.connect(bob).submitWork(1, uri);
      expect((await escrow.getProject(1)).deliveryURI).to.equal(uri);
    });

    it("rejette une double soumission", async function () {
      const { escrow, bob } = await loadFixture(submittedFixture);
      await expect(escrow.connect(bob).submitWork(1, DELIVERY)).to.be.revertedWith("Invalid status");
    });
  });

  // ------------------------------------------------------------------
  describe("approveWork (RM06, RM07, RM11) - Scénario A", function () {
    it("le client valide : Bob reçoit exactement 1 ETH", async function () {
      const { escrow, alice, bob } = await loadFixture(submittedFixture);
      await expect(escrow.connect(alice).approveWork(1)).to.changeEtherBalances(
        [bob, escrow],
        [ONE_ETH, -ONE_ETH]
      );
      expect((await escrow.getProject(1)).status).to.equal(Status.Completed);
      expect(await escrow.totalLocked()).to.equal(0n);
    });

    it("émet PaymentReleased", async function () {
      const { escrow, alice, bob } = await loadFixture(submittedFixture);
      await expect(escrow.connect(alice).approveWork(1))
        .to.emit(escrow, "PaymentReleased")
        .withArgs(1, bob.address, ONE_ETH);
    });

    it("rejette un non-client (RM06)", async function () {
      const { escrow, bob, charlie, arbitrator } = await loadFixture(submittedFixture);
      await expect(escrow.connect(bob).approveWork(1)).to.be.revertedWith("Only client");
      await expect(escrow.connect(charlie).approveWork(1)).to.be.revertedWith("Only client");
      await expect(escrow.connect(arbitrator).approveWork(1)).to.be.revertedWith("Only client");
    });

    it("rejette une validation avant soumission", async function () {
      const { escrow, alice } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(alice).approveWork(1)).to.be.revertedWith("Invalid status");
    });

    it("empêche le double paiement (RM07)", async function () {
      const { escrow, alice } = await loadFixture(submittedFixture);
      await escrow.connect(alice).approveWork(1);
      await expect(escrow.connect(alice).approveWork(1)).to.be.revertedWith("Invalid status");
    });

    it("n'affecte pas les fonds des autres missions", async function () {
      const { escrow, alice, bob } = await loadFixture(submittedFixture);
      await escrow.connect(alice).createProject(bob.address, "Second", { value: ONE_ETH });
      await escrow.connect(alice).approveWork(1);
      expect(await escrow.totalLocked()).to.equal(ONE_ETH); // la mission #2 reste bloquée
    });
  });

  // ------------------------------------------------------------------
  describe("claimPayment (RM13 - délai de validation)", function () {
    it("rejette une réclamation avant le délai", async function () {
      const { escrow, bob } = await loadFixture(submittedFixture);
      await expect(escrow.connect(bob).claimPayment(1)).to.be.revertedWith("Approval timeout not reached");
    });

    it("le freelance réclame le paiement après le délai", async function () {
      const { escrow, bob } = await loadFixture(submittedFixture);
      await time.increase(APPROVAL_TIMEOUT);
      const tx = escrow.connect(bob).claimPayment(1);
      await expect(tx).to.emit(escrow, "PaymentClaimed").withArgs(1, bob.address, ONE_ETH);
      await expect(tx).to.changeEtherBalances([bob, escrow], [ONE_ETH, -ONE_ETH]);
      expect((await escrow.getProject(1)).status).to.equal(Status.Completed);
      expect(await escrow.totalLocked()).to.equal(0n);
    });

    it("rejette un non-freelance", async function () {
      const { escrow, alice, charlie, arbitrator } = await loadFixture(submittedFixture);
      await time.increase(APPROVAL_TIMEOUT);
      for (const s of [alice, charlie, arbitrator]) {
        await expect(escrow.connect(s).claimPayment(1)).to.be.revertedWith("Only designated freelancer");
      }
    });

    it("rejette une réclamation si le client a déjà validé", async function () {
      const { escrow, alice, bob } = await loadFixture(submittedFixture);
      await escrow.connect(alice).approveWork(1);
      await time.increase(APPROVAL_TIMEOUT);
      await expect(escrow.connect(bob).claimPayment(1)).to.be.revertedWith("Invalid status");
    });

    it("rejette une réclamation si un litige est ouvert", async function () {
      const { escrow, alice, bob } = await loadFixture(submittedFixture);
      await escrow.connect(alice).raiseDispute(1, "x");
      await time.increase(APPROVAL_TIMEOUT);
      await expect(escrow.connect(bob).claimPayment(1)).to.be.revertedWith("Invalid status");
    });

    it("annule la transaction si le destinataire refuse les ETH", async function () {
      const { escrow, alice } = await loadFixture(deployFixture);
      const actor = await (await ethers.getContractFactory("MockActor")).deploy();
      const escrowAddr = await escrow.getAddress();
      await escrow.connect(alice).createProject(await actor.getAddress(), "Contract freelancer", { value: ONE_ETH });
      await actor.execute(escrowAddr, escrow.interface.encodeFunctionData("acceptProject", [1]));
      await actor.execute(escrowAddr, escrow.interface.encodeFunctionData("submitWork", [1, DELIVERY]));
      await actor.setRejectEther(true);
      await time.increase(APPROVAL_TIMEOUT);
      await expect(actor.execute(escrowAddr, escrow.interface.encodeFunctionData("claimPayment", [1]))).to.be.revertedWith(
        "Transfer failed"
      );
      expect((await escrow.getProject(1)).status).to.equal(Status.Submitted);
      expect(await escrow.totalLocked()).to.equal(ONE_ETH);
    });
  });

  // ------------------------------------------------------------------
  describe("raiseDispute (RM08)", function () {
    it("le client peut ouvrir un litige", async function () {
      const { escrow, alice } = await loadFixture(submittedFixture);
      await expect(escrow.connect(alice).raiseDispute(1, "Bad quality"))
        .to.emit(escrow, "DisputeRaised")
        .withArgs(1, alice.address, "Bad quality");
      const p = await escrow.getProject(1);
      expect(p.status).to.equal(Status.Disputed);
      expect(p.disputedBy).to.equal(alice.address);
    });

    it("le freelance peut ouvrir un litige", async function () {
      const { escrow, bob } = await loadFixture(submittedFixture);
      await escrow.connect(bob).raiseDispute(1, "Client unresponsive");
      expect((await escrow.getProject(1)).disputedBy).to.equal(bob.address);
    });

    it("rejette un intrus et l'arbitre", async function () {
      const { escrow, charlie, arbitrator } = await loadFixture(submittedFixture);
      await expect(escrow.connect(charlie).raiseDispute(1, "x")).to.be.revertedWith("Only a party can dispute");
      await expect(escrow.connect(arbitrator).raiseDispute(1, "x")).to.be.revertedWith("Only a party can dispute");
    });

    it("rejette un litige du freelance avant soumission", async function () {
      const { escrow, bob } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(bob).raiseDispute(1, "x")).to.be.revertedWith(
        "Only client can dispute before submission"
      );
    });

    it("rejette un litige client avant le délai de soumission", async function () {
      const { escrow, alice } = await loadFixture(acceptedFixture);
      await expect(escrow.connect(alice).raiseDispute(1, "x")).to.be.revertedWith("Submission timeout not reached");
    });

    it("le client peut ouvrir un litige après le délai de soumission", async function () {
      const { escrow, alice, arbitrator } = await loadFixture(acceptedFixture);
      await time.increase(SUBMISSION_TIMEOUT);
      await expect(escrow.connect(alice).raiseDispute(1, "Freelancer never delivered"))
        .to.emit(escrow, "DisputeRaised")
        .withArgs(1, alice.address, "Freelancer never delivered");
      const p = await escrow.getProject(1);
      expect(p.status).to.equal(Status.Disputed);
      expect(p.disputedBy).to.equal(alice.address);
      await expect(escrow.connect(arbitrator).resolveDispute(1, false)).to.changeEtherBalance(alice, ONE_ETH);
    });

    it("rejette un motif vide", async function () {
      const { escrow, alice } = await loadFixture(submittedFixture);
      await expect(escrow.connect(alice).raiseDispute(1, "")).to.be.revertedWith("Reason required");
    });

    it("rejette un motif trop long", async function () {
      const { escrow, alice } = await loadFixture(submittedFixture);
      const reason = "a".repeat(MAX_REASON_LENGTH + 1);
      await expect(escrow.connect(alice).raiseDispute(1, reason)).to.be.revertedWith("Reason too long");
    });

    it("accepte un motif à la longueur maximale", async function () {
      const { escrow, alice } = await loadFixture(submittedFixture);
      const reason = "a".repeat(MAX_REASON_LENGTH);
      await escrow.connect(alice).raiseDispute(1, reason);
      expect((await escrow.getProject(1)).status).to.equal(Status.Disputed);
    });

    it("rejette un litige sur une mission terminée (RM10)", async function () {
      const { escrow, alice } = await loadFixture(submittedFixture);
      await escrow.connect(alice).approveWork(1);
      await expect(escrow.connect(alice).raiseDispute(1, "x")).to.be.revertedWith("Invalid status");
    });

    it("bloque la validation pendant un litige", async function () {
      const { escrow, alice } = await loadFixture(disputedFixture);
      await expect(escrow.connect(alice).approveWork(1)).to.be.revertedWith("Invalid status");
    });
  });

  // ------------------------------------------------------------------
  describe("resolveDispute (RM09) - Scénario C", function () {
    it("l'arbitre rembourse le client", async function () {
      const { escrow, arbitrator, alice } = await loadFixture(disputedFixture);
      await expect(escrow.connect(arbitrator).resolveDispute(1, false)).to.changeEtherBalances(
        [alice, escrow],
        [ONE_ETH, -ONE_ETH]
      );
      expect((await escrow.getProject(1)).status).to.equal(Status.Refunded);
    });

    it("émet DisputeResolved et ProjectRefunded", async function () {
      const { escrow, arbitrator, alice } = await loadFixture(disputedFixture);
      const tx = escrow.connect(arbitrator).resolveDispute(1, false);
      await expect(tx).to.emit(escrow, "DisputeResolved").withArgs(1, arbitrator.address, false);
      await expect(tx).to.emit(escrow, "ProjectRefunded").withArgs(1, alice.address, ONE_ETH);
    });

    it("l'arbitre paie le freelance", async function () {
      const { escrow, arbitrator, bob } = await loadFixture(disputedFixture);
      await expect(escrow.connect(arbitrator).resolveDispute(1, true)).to.changeEtherBalances(
        [bob, escrow],
        [ONE_ETH, -ONE_ETH]
      );
      expect((await escrow.getProject(1)).status).to.equal(Status.Completed);
    });

    it("émet DisputeResolved et PaymentReleased", async function () {
      const { escrow, arbitrator, bob } = await loadFixture(disputedFixture);
      const tx = escrow.connect(arbitrator).resolveDispute(1, true);
      await expect(tx).to.emit(escrow, "DisputeResolved").withArgs(1, arbitrator.address, true);
      await expect(tx).to.emit(escrow, "PaymentReleased").withArgs(1, bob.address, ONE_ETH);
    });

    it("rejette client, freelance et intrus", async function () {
      const { escrow, alice, bob, charlie } = await loadFixture(disputedFixture);
      for (const s of [alice, bob, charlie]) {
        await expect(escrow.connect(s).resolveDispute(1, true)).to.be.revertedWith("Only arbitrator");
      }
    });

    it("rejette la résolution si aucun litige n'est ouvert", async function () {
      const { escrow, arbitrator } = await loadFixture(submittedFixture);
      await expect(escrow.connect(arbitrator).resolveDispute(1, true)).to.be.revertedWith("Invalid status");
    });

    it("empêche de résoudre deux fois (RM07, RM10)", async function () {
      const { escrow, arbitrator } = await loadFixture(disputedFixture);
      await escrow.connect(arbitrator).resolveDispute(1, false);
      await expect(escrow.connect(arbitrator).resolveDispute(1, true)).to.be.revertedWith("Invalid status");
    });
  });

  // ------------------------------------------------------------------
  describe("Sécurité", function () {
    it("bloque la réentrance pendant un remboursement", async function () {
      const { escrow } = await loadFixture(deployFixture);
      const [, , bob] = await ethers.getSigners();
      const actor = await (await ethers.getContractFactory("MockActor")).deploy();
      const escrowAddr = await escrow.getAddress();
      const actorAddr = await actor.getAddress();

      // Le mock est le client : il crée une mission de 1 ETH...
      const createData = escrow.interface.encodeFunctionData("createProject", [bob.address, "Attack"]);
      await actor.execute(escrowAddr, createData, { value: ONE_ETH });
      // Un 2e projet légitime garde des fonds dans le contrat (cible du vol).
      const [, alice] = await ethers.getSigners();
      await escrow.connect(alice).createProject(bob.address, "Victim funds", { value: ONE_ETH * 5n });

      // ...puis tente de se faire rembourser 2 fois pendant la réception des ETH.
      await actor.armAttack(escrowAddr, 1);
      await actor.execute(escrowAddr, escrow.interface.encodeFunctionData("cancelProject", [1]));

      expect(await actor.reentrancyAttempted()).to.equal(true);
      expect(await actor.reentrancySucceeded()).to.equal(false);
      // Le mock n'a reçu que 1 ETH, les 5 ETH de la victime sont intacts.
      expect(await ethers.provider.getBalance(actorAddr)).to.equal(ONE_ETH);
      expect(await escrow.totalLocked()).to.equal(ONE_ETH * 5n);
    });

    it("annule la transaction si le destinataire refuse les ETH (état conservé)", async function () {
      const { escrow, alice } = await loadFixture(deployFixture);
      const actor = await (await ethers.getContractFactory("MockActor")).deploy();
      const escrowAddr = await escrow.getAddress();

      // Le mock est le freelance
      await escrow.connect(alice).createProject(await actor.getAddress(), "Contract freelancer", { value: ONE_ETH });
      await actor.execute(escrowAddr, escrow.interface.encodeFunctionData("acceptProject", [1]));
      await actor.execute(escrowAddr, escrow.interface.encodeFunctionData("submitWork", [1, DELIVERY]));
      await actor.setRejectEther(true);

      await expect(escrow.connect(alice).approveWork(1)).to.be.revertedWith("Transfer failed");
      // Rien n'a bougé : la mission est toujours Submitted et les fonds sont bloqués.
      expect((await escrow.getProject(1)).status).to.equal(Status.Submitted);
      expect(await escrow.totalLocked()).to.equal(ONE_ETH);

      // Le client peut toujours ouvrir un litige et se faire rembourser.
      await escrow.connect(alice).raiseDispute(1, "Freelancer wallet rejects payment");
      const [arbitrator] = await ethers.getSigners();
      await expect(escrow.connect(arbitrator).resolveDispute(1, false)).to.changeEtherBalance(alice, ONE_ETH);
    });

    it("conserve la somme des fonds : le solde du contrat = missions non terminées", async function () {
      const { escrow, alice, bob, arbitrator } = await loadFixture(deployFixture);
      await escrow.connect(alice).createProject(bob.address, "M1", { value: ONE_ETH });
      await escrow.connect(alice).createProject(bob.address, "M2", { value: ONE_ETH * 2n });
      await escrow.connect(alice).createProject(bob.address, "M3", { value: ONE_ETH * 3n });
      expect(await escrow.totalLocked()).to.equal(ONE_ETH * 6n);

      await escrow.connect(alice).cancelProject(1);
      expect(await escrow.totalLocked()).to.equal(ONE_ETH * 5n);

      await escrow.connect(bob).acceptProject(2);
      await escrow.connect(bob).submitWork(2, DELIVERY);
      await escrow.connect(alice).approveWork(2);
      expect(await escrow.totalLocked()).to.equal(ONE_ETH * 3n);

      await escrow.connect(bob).acceptProject(3);
      await escrow.connect(bob).submitWork(3, DELIVERY);
      await escrow.connect(bob).raiseDispute(3, "x");
      await escrow.connect(arbitrator).resolveDispute(3, true);
      expect(await escrow.totalLocked()).to.equal(0n);
    });

    it("totalLocked reste fiable même si des ETH sont forcés dans le contrat", async function () {
      const { escrow } = await loadFixture(createdFixture);
      const escrowAddr = await escrow.getAddress();
      const before = await ethers.provider.getBalance(escrowAddr);
      await ethers.provider.send("hardhat_setBalance", [escrowAddr, ethers.toBeHex(before + ONE_ETH)]);

      expect(await escrow.totalLocked()).to.equal(ONE_ETH);
      expect(await ethers.provider.getBalance(escrowAddr)).to.equal(before + ONE_ETH);
    });
  });
});
