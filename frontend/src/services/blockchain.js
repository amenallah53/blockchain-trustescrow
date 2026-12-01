import { BrowserProvider, Contract, Interface, JsonRpcProvider, formatEther, isAddress } from "ethers";
import deployment from "../contracts/TrustEscrow.json";

// ---------------------------------------------------------------------------
// Configuration (générée par `npm run deploy:local`)
// ---------------------------------------------------------------------------

export const CONTRACT_ADDRESS = deployment.address;
export const EXPECTED_CHAIN_ID = deployment.chainId;
export const ABI = deployment.abi;
export const RPC_URL = import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545";
export const CHAIN_LABEL = EXPECTED_CHAIN_ID === 31337 ? "Hardhat Local" : `Chain ${EXPECTED_CHAIN_ID}`;

export const STATUS = {
  Created: 0,
  Accepted: 1,
  Submitted: 2,
  Disputed: 3,
  Completed: 4,
  Refunded: 5,
  Cancelled: 6,
};

export const STATUS_LABELS = [
  "Fonds déposés",
  "En cours",
  "Livrée",
  "Litige",
  "Payée",
  "Remboursée",
  "Annulée",
];

export const STATUS_DESCRIPTIONS = [
  "Le client a déposé les ETH dans le contrat.",
  "Le freelance a accepté de réaliser la mission.",
  "Le freelance a remis son travail, le client doit répondre.",
  "Une partie conteste, l'arbitre tranche.",
  "Le freelance a reçu le paiement.",
  "L'arbitre a rendu les fonds au client.",
  "Le client a repris ses fonds avant acceptation.",
];

// Comptes publics du nœud Hardhat local (adresses uniquement, jamais de clés).
// Sert uniquement à afficher un nom lisible dans les journaux, jamais à préremplir un formulaire.
export const TEST_ACCOUNTS = [
  { name: "Arbitre", address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" },
  { name: "Alice", address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" },
  { name: "Bob", address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" },
  { name: "Charlie", address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906" },
];

// ---------------------------------------------------------------------------
// Utilitaires d'affichage
// ---------------------------------------------------------------------------

export function sameAddress(a, b) {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}

export function isValidAddress(addr) {
  return typeof addr === "string" && isAddress(addr.trim());
}

export function shortAddress(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}

/** Nom lisible d'une adresse (compte de test connu ou adresse abrégée). */
export function labelFor(addr) {
  if (!addr) return "";
  if (EXPECTED_CHAIN_ID === 31337) {
    const known = TEST_ACCOUNTS.find((t) => sameAddress(t.address, addr));
    if (known) return `${known.name} (${shortAddress(addr)})`;
  }
  return shortAddress(addr);
}

export function formatEth(wei) {
  const n = Number(formatEther(wei));
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 6 });
}

export function formatDate(timestamp) {
  const seconds = Number(timestamp);
  if (!seconds) return "—";
  return new Date(seconds * 1000).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export const hasWallet = () => typeof window !== "undefined" && !!window.ethereum;
export const hasDeployment = () => !!CONTRACT_ADDRESS && ABI.length > 0;

/** Rôles d'une adresse vis-à-vis de l'ensemble des missions. */
export function rolesFor(account, projects, arbitrator) {
  if (!account) return { client: false, freelancer: false, arbitrator: false };
  return {
    client: projects.some((p) => sameAddress(p.client, account)),
    freelancer: projects.some((p) => sameAddress(p.freelancer, account)),
    arbitrator: sameAddress(arbitrator, account),
  };
}

// ---------------------------------------------------------------------------
// Portefeuille (MetaMask)
// ---------------------------------------------------------------------------

export async function connectWallet() {
  if (!hasWallet()) throw new Error("NO_WALLET");
  const provider = new BrowserProvider(window.ethereum);
  const accounts = await provider.send("eth_requestAccounts", []);
  const network = await provider.getNetwork();
  return { account: accounts[0], chainId: Number(network.chainId) };
}

export async function currentWallet() {
  if (!hasWallet()) return { account: null, chainId: null };
  const provider = new BrowserProvider(window.ethereum);
  const accounts = await provider.send("eth_accounts", []);
  const network = await provider.getNetwork();
  return { account: accounts[0] || null, chainId: Number(network.chainId) };
}

/** Demande à MetaMask de passer sur le réseau du contrat (l'ajoute si besoin). */
export async function ensureNetwork() {
  const hexId = "0x" + EXPECTED_CHAIN_ID.toString(16);
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
  } catch (err) {
    if (err.code === 4902 || err.code === -32603) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: hexId,
            chainName: EXPECTED_CHAIN_ID === 31337 ? "Hardhat Local" : `Chain ${EXPECTED_CHAIN_ID}`,
            rpcUrls: [RPC_URL],
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export function onWalletChange(callback) {
  if (!hasWallet()) return () => {};
  const handler = () => callback();
  window.ethereum.on("accountsChanged", handler);
  window.ethereum.on("chainChanged", handler);
  return () => {
    window.ethereum.removeListener("accountsChanged", handler);
    window.ethereum.removeListener("chainChanged", handler);
  };
}

// ---------------------------------------------------------------------------
// Lecture (RPC direct : fonctionne même sans MetaMask)
// ---------------------------------------------------------------------------

const readProvider = new JsonRpcProvider(RPC_URL);
const iface = new Interface(ABI);

function readContract() {
  return new Contract(CONTRACT_ADDRESS, ABI, readProvider);
}

function normalizeProject(p) {
  return {
    id: Number(p.id),
    client: p.client,
    freelancer: p.freelancer,
    amount: p.amount,
    status: Number(p.status),
    description: p.description,
    deliveryURI: p.deliveryURI,
    createdAt: Number(p.createdAt),
    acceptedAt: Number(p.acceptedAt),
    submittedAt: Number(p.submittedAt),
    acceptanceDeadline: Number(p.acceptanceDeadline),
    clientDeposit: p.clientDeposit,
    freelancerDeposit: p.freelancerDeposit,
    arbitrationConsumed: p.arbitrationConsumed,
    arbitrationRefunded: p.arbitrationRefunded,
    disputedBy: p.disputedBy,
  };
}

export async function loadAll() {
  const c = readContract();
  const [counter, arbitrator, locked, timeouts, arbitrationDeposit, acceptanceTimeout, arbitrationTotal, block] = await Promise.all([
    c.projectCounter(), c.arbitrator(), c.totalLocked(), c.getTimeouts(),
    c.getArbitrationDeposit(), c.getAcceptanceTimeout(), c.totalArbitrationDeposits(),
    readProvider.getBlock("latest"),
  ]);
  const [submissionTimeout, approvalTimeout] = timeouts;
  const ids = Array.from({ length: Number(counter) }, (_, i) => i + 1);
  const projects = await Promise.all(ids.map(async (id) => normalizeProject(await c.getProject(id))));
  const events = await loadEvents();
  return {
    projects: projects.reverse(),
    arbitrator,
    locked,
    submissionTimeout: Number(submissionTimeout),
    approvalTimeout: Number(approvalTimeout),
    acceptanceTimeout: Number(acceptanceTimeout),
    arbitrationDeposit,
    arbitrationTotal,
    now: Number(block?.timestamp ?? Math.floor(Date.now() / 1000)),
    events,
  };
}

async function loadEvents() {
  const logs = await readProvider.getLogs({ address: CONTRACT_ADDRESS, fromBlock: 0, toBlock: "latest" });
  return logs
    .map((log) => {
      const parsed = iface.parseLog(log);
      if (!parsed) return null;
      return {
        key: `${log.transactionHash}-${log.index}`,
        name: parsed.name,
        args: parsed.args,
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
      };
    })
    .filter(Boolean)
    .reverse();
}

// ---------------------------------------------------------------------------
// Écriture (transactions signées par MetaMask)
// ---------------------------------------------------------------------------

/**
 * Envoie une transaction et attend sa confirmation.
 * Réautorise explicitement le compte actif avant l'envoi : cela évite l'erreur
 * MetaMask 4100 (« compte non autorisé ») quand le compte sélectionné a changé.
 * @param {string} method  nom de la fonction du contrat
 * @param {Array}  args    arguments
 * @param {bigint} value   ETH à envoyer (wei), optionnel
 */
export async function sendTx(method, args = [], value) {
  if (!hasWallet()) throw new Error("NO_WALLET");
  const provider = new BrowserProvider(window.ethereum);

  const accounts = await provider.send("eth_requestAccounts", []);
  if (!accounts || accounts.length === 0) throw new Error("NO_ACCOUNT");

  const signer = await provider.getSigner(accounts[0]);
  const contract = new Contract(CONTRACT_ADDRESS, ABI, signer);
  const overrides = value !== undefined ? { value } : {};
  const tx = await contract[method](...args, overrides);
  return tx.wait();
}

// ---------------------------------------------------------------------------
// Traduction des erreurs du contrat et du portefeuille
// ---------------------------------------------------------------------------

const REVERT_MESSAGES = {
  "Only designated freelancer": "Rejeté par le contrat : seul le freelance désigné peut effectuer cette action.",
  "Only client": "Rejeté par le contrat : seul le client de la mission peut effectuer cette action.",
  "Only arbitrator": "Rejeté par le contrat : seul l'arbitre peut trancher un litige.",
  "Only a party can dispute": "Rejeté par le contrat : seuls le client ou le freelance peuvent ouvrir un litige.",
  "Only client can dispute before submission": "Rejeté par le contrat : seul le client peut ouvrir un litige avant la soumission.",
  "Submission timeout not reached": "Rejeté par le contrat : le délai de soumission n'est pas encore écoulé.",
  "Approval timeout not reached": "Rejeté par le contrat : le délai de validation n'est pas encore écoulé.",
  "Invalid status": "Rejeté par le contrat : la mission n'est pas dans le bon état pour cette action.",
  "Project does not exist": "Rejeté par le contrat : cette mission n'existe pas.",
  "Amount must be greater than 0": "Rejeté par le contrat : le montant doit être supérieur à zéro.",
  "Client cannot be freelancer": "Rejeté par le contrat : le client ne peut pas être son propre freelance.",
  "Invalid freelancer address": "Rejeté par le contrat : l'adresse du freelance est invalide.",
  "Description required": "Rejeté par le contrat : la description est obligatoire.",
  "Description too long": "Rejeté par le contrat : la description est trop longue (280 caractères maximum).",
  "Delivery URI required": "Rejeté par le contrat : la référence de livraison est obligatoire.",
  "Delivery URI too long": "Rejeté par le contrat : la référence de livraison est trop longue (512 caractères maximum).",
  "Reason required": "Rejeté par le contrat : le motif du litige est obligatoire.",
  "Reason too long": "Rejeté par le contrat : le motif du litige est trop long (280 caractères maximum).",
  "Arbitrator cannot be a party": "Rejeté par le contrat : l'arbitre ne peut pas être client ni freelance.",
  "Transfer failed": "Rejeté par le contrat : le transfert d'ETH a échoué, rien n'a été modifié.",
};

function errorCode(err) {
  return err?.code ?? err?.error?.code ?? err?.info?.error?.code ?? err?.data?.code;
}

export function explainError(err) {
  if (!err) return "Transaction impossible.";
  if (err.message === "NO_WALLET") return "MetaMask n'est pas installé dans ce navigateur.";
  if (err.message === "NO_ACCOUNT") return "Aucun compte autorisé. Ouvrez MetaMask et connectez un compte.";
  if (err.message === "WRONG_NETWORK") return "Votre portefeuille n'est pas sur le réseau du contrat.";

  const haystack = [
    err?.reason,
    err?.revert?.args?.[0],
    err?.shortMessage,
    err?.info?.error?.message,
    err?.error?.error?.message,
    err?.error?.message,
    err?.data?.message,
    err?.message,
  ]
    .filter(Boolean)
    .join(" | ");

  if (/nonce too high/i.test(haystack)) {
    return "MetaMask utilise un nonce périmé pour Hardhat Local. Dans MetaMask, ouvrez Paramètres > Avancé > Effacer les données d'activité pour ce réseau, puis reconnectez le portefeuille et réessayez.";
  }

  const code = errorCode(err);
  if (code === 4001 || code === "ACTION_REJECTED") return "Transaction refusée dans MetaMask.";
  if (code === 4100) {
    return "MetaMask n'autorise pas ce compte pour cette action. Sélectionnez le bon compte, puis reconnectez le portefeuille.";
  }
  if (code === -32603) {
    return "MetaMask a rencontré une erreur interne. Vérifiez le compte et le réseau sélectionnés, puis réessayez.";
  }

  for (const [key, text] of Object.entries(REVERT_MESSAGES)) {
    if (haystack.includes(key)) return text;
  }
  if (/invalid (address|ENS)|bad address/i.test(haystack)) return "Adresse Ethereum invalide.";
  if (/insufficient funds/i.test(haystack)) return "Fonds insuffisants sur ce compte pour payer le montant et le gas.";
  return `Erreur : ${err?.shortMessage || err?.error?.message || err?.message || "transaction impossible"}`;
}

/** Charge un instantané des contrats déployés sur la vraie blockchain (pour la démo). */
export async function loadDemoSnapshot() {
  const c = readContract();
  const accounts = [
    ["Alice", "Client", "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"],
    ["Bob", "Freelance", "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"],
    ["Juror 1", "Volunteer", "0x90F79bf6EB2c4f870365E785982E1f101E93b906"],
    ["Juror 2", "Volunteer", "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65"],
    ["Juror 3", "Volunteer", "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"],
    ["Juror 4", "Volunteer", "0x976EA74026E726554dB657fA54763abd0C3a0aa9"],
    ["Juror 5", "Volunteer", "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955"],
  ];
  const participants = await Promise.all(accounts.map(async ([name, role, address]) => ({
    name, role, address,
    balance: await readProvider.getBalance(address),
    withdrawable: await c.withdrawalBalanceOf(address),
  })));
  const counter = Number(await c.projectCounter());
  const projects = [];
  for (let id = 1; id <= counter; id++) projects.push(normalizeProject(await c.getProject(id)));
  const matching = projects.filter((p) => p.description === "Develop a responsive company website");
  return {
    participants,
    normal: matching.find((p) => p.status === 4) || null,
    dispute: matching.find((p) => p.status === 3 || p.status === 5) || null,
    locked: await c.totalLocked(),
    reserve: await c.totalArbitrationDeposits(),
    events: await loadEvents(),
  };
}
