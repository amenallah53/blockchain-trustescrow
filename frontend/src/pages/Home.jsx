import { STATUS, STATUS_LABELS, TEST_ACCOUNTS, EXPECTED_CHAIN_ID, formatEth, hasWallet } from "../services/blockchain.js";
import EventLog from "../components/EventLog.jsx";

const STATE_HELP = [
  "Le client a déposé les ETH dans le contrat.",
  "Le freelance a accepté de réaliser la mission.",
  "Le freelance a remis son travail, le client doit répondre.",
  "Une partie conteste, l'arbitre tranche.",
  "Le freelance a reçu le paiement.",
  "L'arbitre a rendu les fonds au client.",
  "Le client a repris ses fonds avant acceptation.",
];

export default function Home({ data, wallet, onConnect, onTab }) {
  const counts = STATE_HELP.map((_, s) => data.projects.filter((p) => p.status === s).length);
  const open = data.projects.filter((p) => [STATUS.Created, STATUS.Accepted, STATUS.Submitted, STATUS.Disputed].includes(p.status)).length;

  return (
    <>
      <section className="hero">
        <h1 className="hero-title">Le client paie, le freelance livre, le contrat tient les fonds.</h1>
        <p className="hero-text">
          Les ETH restent bloqués dans le smart contract tant que la livraison n'est pas validée. Aucun intermédiaire ne peut les déplacer :
          seules les règles du contrat décident du paiement, du remboursement ou de l'arbitrage.
        </p>
        <div className="hero-actions">
          {!wallet.account && (
            <button className="btn btn-primary" onClick={onConnect}>
              {hasWallet() ? "Connecter MetaMask" : "Installer MetaMask pour agir"}
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => onTab("client")}>
            Créer une mission
          </button>
        </div>
      </section>

      <section className="panel" aria-labelledby="vault-title">
        <div className="panel-head">
          <h2 id="vault-title">Cycle de vie des missions</h2>
          <p className="panel-sub">
            <strong className="num">{formatEth(data.locked)} ETH</strong> sont actuellement bloqués dans le contrat, répartis sur {open}{" "}
            mission{open > 1 ? "s" : ""} ouverte{open > 1 ? "s" : ""}.
          </p>
        </div>
        <ul className="state-strip">
          {STATE_HELP.map((help, s) => (
            <li key={s} className={`state-cell state-${s}${counts[s] === 0 ? " state-empty" : ""}`}>
              <span className="state-count num">{counts[s]}</span>
              <span className="state-name">{STATUS_LABELS[s]}</span>
              <span className="state-help">{help}</span>
            </li>
          ))}
        </ul>
      </section>

      {EXPECTED_CHAIN_ID === 31337 && (
        <section className="panel" aria-labelledby="accounts-title">
          <div className="panel-head">
            <h2 id="accounts-title">Comptes de test du réseau local</h2>
            <p className="panel-sub">
              Importez dans MetaMask les clés affichées par <code>npm run node</code>, puis changez de compte selon le rôle à jouer.
            </p>
          </div>
          <ul className="accounts">
            {TEST_ACCOUNTS.map((a, i) => (
              <li key={a.address}>
                <strong>{a.name}</strong>
                <span className="role-hint">{["Arbitre désigné au déploiement", "Client des scénarios", "Freelance des scénarios", "Intrus (accès refusé)"][i]}</span>
                <code>{a.address}</code>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel" aria-labelledby="recent-title">
        <div className="panel-head">
          <h2 id="recent-title">Dernières opérations</h2>
          <button className="btn btn-small btn-ghost" onClick={() => onTab("journal")}>
            Voir tout le journal
          </button>
        </div>
        <EventLog events={data.events} limit={5} />
      </section>
    </>
  );
}
