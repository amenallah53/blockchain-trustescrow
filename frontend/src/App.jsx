import { useMemo } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { parseEther } from "ethers";
import {
  CONTRACT_ADDRESS,
  RPC_URL,
  hasDeployment,
  isValidAddress,
  rolesFor,
  sameAddress,
} from "./services/blockchain.js";
import useEscrowData from "./hooks/useEscrowData.js";
import useToast from "./hooks/useToast.js";
import useTransaction from "./hooks/useTransaction.js";
import useWallet from "./hooks/useWallet.js";
import Navbar from "./components/Navbar.jsx";
import Toast from "./components/Toast.jsx";
import Landing from "./pages/Landing.jsx";
import Explore from "./pages/Explore.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import MissionDetail from "./pages/MissionDetail.jsx";
import PocDashboard from "./pages/PocDashboard.jsx";

function roleLabel(roles) {
  if (!roles) return "";
  if (roles.arbitrator) return "Arbitre";
  if (roles.client && roles.freelancer) return "Client & freelance";
  if (roles.client) return "Client";
  if (roles.freelancer) return "Freelance";
  return "";
}

export default function App() {
  const { toast, show, clear } = useToast();
  const { wallet, connect, switchNetwork } = useWallet(show);
  const { data, loadError, refresh } = useEscrowData();
  const { busy, run } = useTransaction(wallet, refresh, show);

  const handleAction = (method, args, label, value) => run(label, method, args, value);

  const handleCreate = ({ freelancer, amount, description }, onDone) => {
    const address = (freelancer || "").trim();
    const text = (description || "").trim();

    if (!isValidAddress(address)) {
      show("error", "Adresse du freelance invalide. Vérifiez l'adresse Ethereum (0x…).");
      return;
    }
    if (sameAddress(address, wallet.account)) {
      show("error", "Vous ne pouvez pas désigner votre propre compte comme freelance.");
      return;
    }
    if (sameAddress(address, data.arbitrator)) {
      show("error", "L'arbitre ne peut pas être partie à une mission.");
      return;
    }
    if (!text) {
      show("error", "La description de la mission est obligatoire.");
      return;
    }

    let value;
    try {
      value = parseEther((amount || "").trim());
    } catch {
      show("error", "Montant invalide : saisissez un nombre, par exemple 0.5.");
      return;
    }
    if (value <= 0n) {
      show("error", "Le montant déposé doit être supérieur à zéro.");
      return;
    }

    const deposit = data.arbitrationDeposit || 25000000000000000n;
    run("Création de la mission", "createProject", [address, text, value], value + deposit, onDone);
  };

  const roles = useMemo(
    () => rolesFor(wallet.account, data.projects, data.arbitrator),
    [wallet.account, data.projects, data.arbitrator]
  );

  if (!hasDeployment()) {
    return (
      <main className="page">
        <p className="notice notice-alert">
          Aucun contrat déployé. Lancez <code>npm run node</code> puis <code>npm run deploy:local</code> à la racine du projet, et rechargez cette page.
        </p>
      </main>
    );
  }

  const pageProps = {
    data,
    wallet,
    roles,
    busy,
    onAction: handleAction,
    onCreate: handleCreate,
    onConnect: connect,
  };

  return (
    <>
      <Navbar
        wallet={wallet}
        role={roleLabel(roles)}
        onConnect={connect}
        onSwitchNetwork={switchNetwork}
      />

      {loadError && (
        <div className="page">
          <p className="notice notice-alert" role="alert">
            Impossible de lire le contrat <code>{CONTRACT_ADDRESS}</code> via {RPC_URL}. Vérifiez que le nœud local tourne (<code>npm run node</code>) et
            que le contrat a été redéployé (<code>npm run deploy:local</code>) après chaque redémarrage du nœud.
          </p>
        </div>
      )}

      <Routes>
        <Route path="/" element={<Landing data={data} wallet={wallet} onConnect={connect} />} />
        <Route path="/explore" element={<Explore data={data} wallet={wallet} />} />
        <Route path="/app" element={<Dashboard {...pageProps} />} />
        <Route path="/app/mission/:id" element={<MissionDetail {...pageProps} />} />
        <Route path="/app/poc-dashboard" element={<PocDashboard {...pageProps} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Toast toast={toast} onClose={clear} />
    </>
  );
}
