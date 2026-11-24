import { shortAddress, labelFor, EXPECTED_CHAIN_ID } from "../services/blockchain.js";

const TABS = [
  { id: "home", label: "Accueil" },
  { id: "client", label: "Client" },
  { id: "freelancer", label: "Freelance" },
  { id: "admin", label: "Arbitre" },
  { id: "journal", label: "Journal" },
];

export default function Navbar({ tab, onTab, wallet, role, onConnect, onSwitchNetwork, demoMode, onDemoMode }) {
  const wrongNetwork = wallet.account && wallet.chainId !== EXPECTED_CHAIN_ID;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">TrustEscrow</span>
        </div>

        <div className="wallet">
          {wallet.account ? (
            <>
              <span className="role-chip">{role}</span>
              <span className="account" title={wallet.account}>
                {labelFor(wallet.account) || shortAddress(wallet.account)}
              </span>
              {wrongNetwork && (
                <button className="btn btn-small btn-warn" onClick={onSwitchNetwork}>
                  Changer de réseau
                </button>
              )}
            </>
          ) : (
            <button className="btn btn-primary" onClick={onConnect}>
              Connecter MetaMask
            </button>
          )}
        </div>
      </div>

      <div className="topbar-inner topbar-tabs">
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`tab${tab === t.id ? " tab-active" : ""}`}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => onTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <label className="demo-toggle" title="Affiche toutes les actions, même interdites, pour montrer le rejet par le contrat">
          <input type="checkbox" checked={demoMode} onChange={(e) => onDemoMode(e.target.checked)} />
          Mode test des rejets
        </label>
      </div>
    </header>
  );
}
