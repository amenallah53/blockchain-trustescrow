import { useState } from "react";
import { Link } from "react-router-dom";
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
 * Carte d'une mission. Les actions affichées dépendent uniquement du rôle réel
 * du compte connecté et de l'état de la mission : un tiers ne voit aucune action.
 * `readOnly` force un affichage de consultation (page publique Explorer).
 */
export default function ProjectCard({
  project,
  account,
  arbitrator,
  busy,
  onAction,
  readOnly = false,
  showDetailLink = true,
  submissionTimeout = 0,
  approvalTimeout = 0,
  now = Math.floor(Date.now() / 1000),
}) {
  const [uri, setUri] = useState("");
  const [reason, setReason] = useState("");

  const { id, status } = project;
  const isClient = sameAddress(project.client, account);
  const isFreelancer = sameAddress(project.freelancer, account);
  const isArbitrator = sameAddress(arbitrator, account);
  const can = (allowed) => !readOnly && !!account && allowed;

  const submissionDeadline = project.acceptedAt ? project.acceptedAt + submissionTimeout : 0;
  const approvalDeadline = project.submittedAt ? project.submittedAt + approvalTimeout : 0;
  const acceptDeadlineExpired = status === STATUS.Created && now >= project.acceptanceDeadline;
  const canClientDisputeAccepted = isClient && status === STATUS.Accepted && now >= submissionDeadline;
  const canDispute =
    (isClient && status === STATUS.Submitted) ||
    canClientDisputeAccepted ||
    (isFreelancer && status === STATUS.Submitted);

  const showAccept = can(isFreelancer && status === STATUS.Created && !acceptDeadlineExpired);
  const showCancel = can(isClient && status === STATUS.Created);
  const showSubmit = can(isFreelancer && status === STATUS.Accepted);
  const showApprove = can(isClient && status === STATUS.Submitted);
  const showDispute = can(canDispute);
  const showResolve = can(isArbitrator && status === STATUS.Disputed);
  const showClaim = can(isFreelancer && status === STATUS.Submitted && now >= approvalDeadline);
  const showAcceptedDisputeWait = !readOnly && isClient && status === STATUS.Accepted && !canClientDisputeAccepted;
  const showClaimWait = !readOnly && isFreelancer && status === STATUS.Submitted && !showClaim;
  const showTimeoutRefund = can(status === STATUS.Created && acceptDeadlineExpired);
  const anyAction =
    showAccept || showCancel || showTimeoutRefund || showSubmit || showApprove || showDispute || showResolve || showClaim;

  const disabled = busy;

  return (
    <article className="card" aria-labelledby={`project-${id}`}>
      <header className="card-head">
        <div>
          <h3 id={`project-${id}`} className="card-title">
            Mission {id} : {project.description}
          </h3>
          {showDetailLink && (
            <Link className="card-detail-link" to={`/app/mission/${id}`}>
              Voir le détail
            </Link>
          )}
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
        <div className="amount" aria-label="Dépôt d'arbitrage">
          <span className="amount-value">{formatEth(project.clientDeposit || 25000000000000000n)}</span>
          <span className="amount-unit">ETH dépôt</span>
          <span className="amount-note">{project.arbitrationConsumed ? "réserve consommée" : project.arbitrationRefunded ? "dépôts remboursés" : "remboursable sans litige"}</span>
        </div>
      </div>

      {status === STATUS.Created && (
        <p className="notice">Acceptation possible jusqu'au {project.acceptanceDeadline ? new Date(project.acceptanceDeadline * 1000).toLocaleString("fr-FR") : "—"}. Le freelance doit envoyer 0.025 ETH.</p>
      )}

      <Lifecycle status={status} />

      {project.deliveryURI && (
        <p className="delivery">
          Livraison (hors chaîne) : <code>{project.deliveryURI}</code>
        </p>
      )}
      {status === STATUS.Disputed && project.disputedBy && (
        <p className="notice notice-alert">Litige ouvert par {labelFor(project.disputedBy)}. L'arbitre doit trancher.</p>
      )}
      {showAcceptedDisputeWait && (
        <p className="notice">
          Si le freelance ne soumet rien, vous pourrez ouvrir un litige après le délai de soumission.
        </p>
      )}
      {showClaimWait && (
        <p className="notice">
          Si le client ne répond pas, vous pourrez réclamer le paiement après le délai de validation.
        </p>
      )}

      {anyAction && (
        <div className="actions">
          {showSubmit && (
            <label className="field-inline">
              <span>Référence de la livraison</span>
              <input
                value={uri}
                onChange={(e) => setUri(e.target.value)}
                placeholder="ipfs://… ou https://…"
                autoComplete="off"
              />
            </label>
          )}
          {showDispute && (
            <label className="field-inline">
              <span>Motif du litige</span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Décrivez brièvement le désaccord"
                autoComplete="off"
              />
            </label>
          )}

          <div className="button-row">
            {showAccept && (
              <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("acceptProject", [id], "Acceptation de la mission", 25000000000000000n)}>
                Accepter avec 0.025 ETH
              </button>
            )}
            {showCancel && (
              <button className="btn btn-ghost" disabled={disabled} onClick={() => onAction("cancelProject", [id], "Annulation de la mission")}>
                Annuler et récupérer les fonds
              </button>
            )}
            {showSubmit && (
              <button
                className="btn btn-primary"
                disabled={disabled || !uri.trim()}
                title={!uri.trim() ? "Renseignez une référence de livraison" : undefined}
                onClick={() => onAction("submitWork", [id, uri.trim()], "Soumission du travail")}
              >
                Soumettre le travail
              </button>
            )}
            {showApprove && (
              <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("approveWork", [id], "Validation et paiement")}>
                Valider et payer le freelance
              </button>
            )}
            {showClaim && (
              <button className="btn btn-primary" disabled={disabled} onClick={() => onAction("claimPayment", [id], "Réclamation du paiement")}>
                Réclamer le paiement
              </button>
            )}
            {showDispute && (
              <button
                className="btn btn-danger"
                disabled={disabled || !reason.trim()}
                title={!reason.trim() ? "Renseignez un motif de litige" : undefined}
                onClick={() => onAction("raiseDispute", [id, reason.trim()], "Ouverture du litige")}
              >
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
            {showTimeoutRefund && (
              <button className="btn btn-ghost" disabled={disabled} onClick={() => onAction("refundUnacceptedProject", [id], "Remboursement après expiration")}>Remboursement expiration</button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
