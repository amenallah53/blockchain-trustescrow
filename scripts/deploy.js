// Déploie TrustEscrow et exporte l'adresse + l'ABI vers le frontend.
//   Local  : npm run deploy:local   (après `npm run node`)
//   Sepolia: npm run deploy:sepolia (optionnel, .env requis)
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const { ethers, network, artifacts } = hre;
  const [deployer] = await ethers.getSigners();
  const arbitrator = process.env.ARBITRATOR_ADDRESS || deployer.address;

  console.log(`Réseau      : ${network.name}`);
  console.log(`Déployeur   : ${deployer.address}`);
  console.log(`Arbitre     : ${arbitrator}`);

  const factory = await ethers.getContractFactory("TrustEscrow");
  const escrow = await factory.deploy(arbitrator);
  await escrow.waitForDeployment();
  const address = await escrow.getAddress();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  console.log(`TrustEscrow déployé à : ${address}`);

  const artifact = await artifacts.readArtifact("TrustEscrow");
  const output = {
    address,
    chainId,
    network: network.name,
    arbitrator,
    deployedAt: new Date().toISOString(),
    abi: artifact.abi,
  };

  const target = path.join(__dirname, "..", "frontend", "src", "contracts", "TrustEscrow.json");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(output, null, 2));
  console.log(`ABI + adresse exportés vers ${path.relative(process.cwd(), target)}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
