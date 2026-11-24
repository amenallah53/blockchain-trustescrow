import { useCallback, useEffect, useState } from "react";
import { parseEther } from "ethers";
import {
  EXPECTED_CHAIN_ID,
  CONTRACT_ADDRESS,
  RPC_URL,
  connectWallet,
  currentWallet,
  ensureNetwork,
  explainError,
  hasDeployment,
  loadAll,
  onWalletChange,
  sameAddress,
  sendTx,
} from "./services/blockchain.js";
import Navbar from "./components/Navbar.jsx";
import Toast from "./components/Toast.jsx";
import EventLog from "./components/EventLog.jsx";
import Home from "./pages/Home.jsx";
import ClientDashboard from "./pages/ClientDashboard.jsx";
import FreelancerDashboard from "./pages/FreelancerDashboard.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";

const EMPTY = { projects: [], events: [], arbitrator: null, locked: 0n };

export default function App() {
  const [tab, setTab] = useState("home");
  const [wallet, setWallet] = useState({ account: null, chainId: null });
  const [data, setData] = useState(EMPTY);
  const [loadError, setLoadError] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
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
      if (w.chainId !== EXPECTED_CHAIN_ID) await ensureNetwork();
    } catch (err) {
      setToast({ kind: "error", text: explainError(err) });
    }
  };

  const handleSwitchNetwork = async () => {
    try {
      await ensureNetwork();
    } catch (err) {
      setToast({ kind: "error", text: explainError(err) });
    }
  };

  // --- Transactions ----------------------------------------------------------
  const run = async (label, method, args, value, onDone) => {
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
    let value;
    try {
      value = parseEther(amount);
    } catch {
      setToast({ kind: "error", text: "Montant invalide : saisissez un nombre, par exemple 0.5." });
      return;
    }
    // Les valeurs invalides (0 ETH, auto-désignation...) sont envoyées telles quelles :
    // c'est le contrat qui les rejette, ce qui permet de le démontrer.
    run("Création de la mission", "createProject", [freelancer, description], value, onDone);
  };

  // --- Rôle affiché ----------------------------------------------------------
  const role = (() => {
    if (!wallet.account) return "";
    if (sameAddress(wallet.account, data.arbitrator)) return "Arbitre";
    const asClient = data.projects.filter((p) => sameAddress(p.client, wallet.account)).length;
    const asFreelancer = data.projects.filter((p) => sameAddress(p.freelancer, wallet.account)).length;
    if (asClient && asFreelancer) return "Client et freelance";
    if (asClient) return "Client";
    if (asFreelancer) return "Freelance";
    return "Visiteur";
  })();

  const pageProps = { data, wallet, demoMode, busy, onAction: handleAction };

  // --- Rendu -----------------------------------------------------------------
  if (!hasDeployment()) {
    return (
      <main className="page">
        <p className="notice notice-alert">
          Aucun contrat déployé. Lancez <code>npm run node</code> puis <code>npm run deploy:local</code> à la racine du projet, et rechargez cette page.
        </p>
      </main>
    );
  }

  return (
    <>
      <Navbar
        tab={tab}
        onTab={setTab}
        wallet={wallet}
        role={role}
        onConnect={handleConnect}
        onSwitchNetwork={handleSwitchNetwork}
        demoMode={demoMode}
        onDemoMode={setDemoMode}
      />

      <main className="page">
        {loadError && (
          <p className="notice notice-alert" role="alert">
            Impossible de lire le contrat <code>{CONTRACT_ADDRESS}</code> via {RPC_URL}. Vérifiez que le nœud local tourne (<code>npm run node</code>) et que
            le contrat a été redéployé (<code>npm run deploy:local</code>) après chaque redémarrage du nœud.
          </p>
        )}
        {demoMode && (
          <p className="notice">
            Mode test des rejets activé : toutes les actions sont affichées, même celles que votre rôle n'autorise pas. Le contrat refusera les opérations
            interdites, c'est ce que cette démonstration illustre.
          </p>
        )}

        {tab === "home" && <Home data={data} wallet={wallet} onConnect={handleConnect} onTab={setTab} />}
        {tab === "client" && <ClientDashboard {...pageProps} onCreate={handleCreate} />}
        {tab === "freelancer" && <FreelancerDashboard {...pageProps} />}
        {tab === "admin" && <AdminDashboard {...pageProps} />}
        {tab === "journal" && (
          <section className="panel" aria-labelledby="journal-title">
            <div className="panel-head">
              <h2 id="journal-title">Journal des événements du contrat</h2>
              <p className="panel-sub">Chaque opération métier émet un événement enregistré sur la blockchain, consultable par tous.</p>
            </div>
            <EventLog events={data.events} />
          </section>
        )}
      </main>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
