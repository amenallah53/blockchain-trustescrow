import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { parseEther } from "ethers";
import {
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  RPC_URL,
  connectWallet,
  currentWallet,
  ensureNetwork,
  explainError,
  hasDeployment,
  isValidAddress,
  loadAll,
  onWalletChange,
  rolesFor,
  sameAddress,
  sendTx,
} from "./services/blockchain.js";
import Navbar from "./components/Navbar.jsx";
import Toast from "./components/Toast.jsx";
import Landing from "./pages/Landing.jsx";
import Explore from "./pages/Explore.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import MissionDetail from "./pages/MissionDetail.jsx";

const EMPTY = { projects: [], events: [], arbitrator: null, locked: 0n };

function roleLabel(roles) {
  if (!roles) return "";
  if (roles.arbitrator) return "Arbitre";
  if (roles.client && roles.freelancer) return "Client & freelance";
  if (roles.client) return "Client";
  if (roles.freelancer) return "Freelance";
  return "";
}

export default function App() {
  const [wallet, setWallet] = useState({ account: null, chainId: null });
  const [data, setData] = useState(EMPTY);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  // --- Données on-chain (lecture RPC, rafraîchie régulièrement) -------------
  const refresh = useCallback(async () => {
    if (!hasDeployment()) return;
    try {
      setData(await loadAll());
      setLoadError(null);
    } catch (err) {
      setLoadError(err);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  // --- Portefeuille ----------------------------------------------------------
  const syncWallet = useCallback(async () => {
    try {
      setWallet(await currentWallet());
    } catch {
      setWallet({ account: null, chainId: null });
    }
  }, []);

  useEffect(() => {
    syncWallet();
    return onWalletChange(syncWallet);
  }, [syncWallet]);

  const handleConnect = async () => {
    try {
      const w = await connectWallet();
      setWallet(w);
      if (w.chainId !== EXPECTED_CHAIN_ID) {
        await ensureNetwork();
        await syncWallet();
      }
    } catch (err) {
      setToast({ kind: "error", text: explainError(err) });
    }
  };

  const handleSwitchNetwork = async () => {
    try {
      await ensureNetwork();
      await syncWallet();
    } catch (err) {
      setToast({ kind: "error", text: explainError(err) });
    }
  };

  // --- Transactions ----------------------------------------------------------
  const run = async (label, method, args, value, onDone) => {
    if (!wallet.account) {
      setToast({ kind: "error", text: "Connectez votre portefeuille pour effectuer cette action." });
      return;
    }
    if (wallet.chainId !== EXPECTED_CHAIN_ID) {
      setToast({ kind: "error", text: "Votre portefeuille n'est pas sur le réseau du contrat. Utilisez « Changer de réseau »." });
      return;
    }
    setBusy(true);
    setToast({ kind: "pending", text: `${label} : en attente de confirmation…` });
    try {
      await sendTx(method, args, value);
      setToast({ kind: "success", text: `${label} : confirmée sur la blockchain.` });
      onDone?.();
      await refresh();
    } catch (err) {
      setToast({ kind: "error", text: explainError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleAction = (method, args, label) => run(label, method, args);

  const handleCreate = ({ freelancer, amount, description }, onDone) => {
    const address = (freelancer || "").trim();
    const text = (description || "").trim();

    if (!isValidAddress(address)) {
      setToast({ kind: "error", text: "Adresse du freelance invalide. Vérifiez l'adresse Ethereum (0x…)." });
      return;
    }
    if (sameAddress(address, wallet.account)) {
      setToast({ kind: "error", text: "Vous ne pouvez pas désigner votre propre compte comme freelance." });
      return;
    }
    if (sameAddress(address, data.arbitrator)) {
      setToast({ kind: "error", text: "L'arbitre ne peut pas être partie à une mission." });
      return;
    }
    if (!text) {
      setToast({ kind: "error", text: "La description de la mission est obligatoire." });
      return;
    }

    let value;
    try {
      value = parseEther((amount || "").trim());
    } catch {
      setToast({ kind: "error", text: "Montant invalide : saisissez un nombre, par exemple 0.5." });
      return;
    }
    if (value <= 0n) {
      setToast({ kind: "error", text: "Le montant déposé doit être supérieur à zéro." });
      return;
    }

    run("Création de la mission", "createProject", [address, text], value, onDone);
  };

  // --- Rôle affiché ----------------------------------------------------------
  const roles = useMemo(() => rolesFor(wallet.account, data.projects, data.arbitrator), [wallet.account, data.projects, data.arbitrator]);

  if (!hasDeployment()) {
    return (
      <main className="page">
        <p className="notice notice-alert">
          Aucun contrat déployé. Lancez <code>npm run node</code> puis <code>npm run deploy:local</code> à la racine du projet, et rechargez cette page.
        </p>
      </main>
    );
  }

  const pageProps = { data, wallet, roles, busy, onAction: handleAction, onCreate: handleCreate, onConnect: handleConnect };

  return (
    <>
      <Navbar
        wallet={wallet}
        role={roleLabel(roles)}
        onConnect={handleConnect}
        onSwitchNetwork={handleSwitchNetwork}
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
        <Route path="/" element={<Landing data={data} wallet={wallet} onConnect={handleConnect} />} />
        <Route path="/explore" element={<Explore data={data} wallet={wallet} />} />
        <Route path="/app" element={<Dashboard {...pageProps} />} />
        <Route path="/app/mission/:id" element={<MissionDetail {...pageProps} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
