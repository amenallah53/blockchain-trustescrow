import { useState } from "react";
import { STATUS, formatEth, labelFor, sameAddress } from "../services/blockchain.js";
import StatusBadge from "./StatusBadge.jsx";
import Lifecycle from "./Lifecycle.jsx";

const TERMINAL = [STATUS.Completed, STATUS.Refunded, STATUS.Cancelled];

function Party({ title, address, account }) {
  return (
    <div className="party">
      <dt>{title}</dt>
      <dd title={address}>
        {labelFor(address)}
        {sameAddress(address, account) && <span className="you"> vous</span>}
      </dd>
    </div>
  );
}

/**
 * Carte d'une mission. Les boutons affichés dépendent du rôle du compte connecté
 * et de l'état de la mission. En "mode test des rejets", toutes les actions sont
 * proposées pour démontrer que c'est bien le contrat qui refuse les opérations interdites.
 */
export default function ProjectCard({ project, account, arbitrator, demoMode, busy, onAction }) {
  const [uri, setUri] = useState("ipfs://QmLivrableDemo");
  const [reason, setReason] = useState("Le livrable ne correspond pas à la description");

  const { id, status } = project;
  const isClient = sameAddress(project.client, account);
  const isFreelancer = sameAddress(project.freelancer, account);
  const isArbitrator = sameAddress(arbitrator, account);
  const can = (allowed) => !!account && (demoMode || allowed);

  const showAccept = can(isFreelancer && status === STATUS.Created);
  const showCancel = can(isClient && status === STATUS.Created);
  const showSubmit = can(isFreelancer && status === STATUS.Accepted);
  const showApprove = can(isClient && status === STATUS.Submitted);
  const showDispute = can((isClient || isFreelancer) && status === STATUS.Submitted);
  const showResolve = can(isArbitrator && status === STATUS.Disputed);
  const anyAction = showAccept || showCancel || showSubmit || showApprove || showDispute || showResolve;

  const disabled = busy;

  return (
    <article className="card" aria-labelledby={`project-${id}`}>
      <header className="card-head">
        <div>
          <h3 id={`project-${id}`} className="card-title">
            Mission {id} : {project.description}
          </h3>
        </div>
        <StatusBadge status={status} />
      </header>

      <div className="card-body">
        <dl className="parties">
          <Party title="Client" address={project.client} account={account} />
          <Party title="Freelance" address={project.freelancer} account={account} />
        </dl>
        <div className="amount" aria-label={`Montant ${formatEth(project.amount)} ETH`}>
          <span className="amount-value">{formatEth(project.amount)}</span>
          <span className="amount-unit">ETH</span>
          <span className="amount-note">
            {TERMINAL.includes(status) ? (status === STATUS.Completed ? "versés au freelance" : "rendus au client") : "bloqués dans le contrat"}
          </span>
        </div>
      </div>

      <Lifecycle status={status} />

      {project.deliveryURI && (
        <p className="delivery">
          Livraison (hors chaîne) : <code>{project.deliveryURI}</code>
        </p>
      )}
      {status === STATUS.Disputed && project.disputedBy && (
        <p className="notice notice-alert">Litige ouvert par {labelFor(project.disputedBy)}. L'arbitre doit trancher.</p>
      )}

      {anyAction && (
        <div className="actions">
          {showSubmit && (
            <label className="field-inline">
              <span>Référence de la livraison</span>
              <input value={uri} onChange={(e) => setUri(e.target.value)} placeholder="ipfs://… ou https://…" />
            </label>
          )}
          {showDispute && (
            <label className="field-inline">
              <span>Motif du litige</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          )}

          <div className="button-row">
            {showAccept && (
              <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("acceptProject", [id], "Acceptation de la mission")}>
                Accepter la mission
              </button>
            )}
            {showCancel && (
              <button className="btn btn-ghost" disabled={disabled} onClick={() => onAction("cancelProject", [id], "Annulation de la mission")}>
                Annuler et récupérer les fonds
              </button>
            )}
            {showSubmit && (
              <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("submitWork", [id, uri], "Soumission du travail")}>
                Soumettre le travail
              </button>
            )}
            {showApprove && (
              <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("approveWork", [id], "Validation et paiement")}>
                Valider et payer le freelance
              </button>
            )}
            {showDispute && (
              <button className="btn btn-danger" disabled={disabled} onClick={() => onAction("raiseDispute", [id, reason], "Ouverture du litige")}>
                Ouvrir un litige
              </button>
            )}
            {showResolve && (
              <>
                <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("resolveDispute", [id, true], "Décision : payer le freelance")}>
                  Payer le freelance
                </button>
                <button className="btn btn-danger" disabled={disabled} onClick={() => onAction("resolveDispute", [id, false], "Décision : rembourser le client")}>
                  Rembourser le client
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
