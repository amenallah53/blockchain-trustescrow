import { Link, NavLink } from "react-router-dom";
import { shortAddress, labelFor, EXPECTED_CHAIN_ID } from "../services/blockchain.js";

export default function Navbar({ wallet, role, onConnect, onSwitchNetwork }) {
  const wrongNetwork = wallet.account && wallet.chainId !== EXPECTED_CHAIN_ID;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand" aria-label="TrustEscrow, accueil">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">TrustEscrow</span>
        </Link>

        <nav className="main-nav" aria-label="Navigation principale">
          <NavLink to="/explore" className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}>
            Explorer
          </NavLink>
          {wallet.account && (
            <>
              <NavLink to="/app" className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}>
                Tableau de bord
              </NavLink>
              <NavLink to="/app/poc-dashboard" className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}>
                PoC Soutenance
              </NavLink>
            </>
          )}
        </nav>

        <div className="wallet">
          {wallet.account ? (
            <>
              {role && <span className="role-chip">{role}</span>}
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
              Connecter le portefeuille
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
