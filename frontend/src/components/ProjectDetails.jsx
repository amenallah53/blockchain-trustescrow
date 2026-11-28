import {
  CHAIN_LABEL,
  CONTRACT_ADDRESS,
  STATUS_LABELS,
  formatDate,
  formatEth,
} from "../services/blockchain.js";
import AddressChip from "./AddressChip.jsx";

export default function ProjectDetails({ project, arbitrator, events = [] }) {
  const dispute = events.find((e) => e.name === "DisputeRaised" && Number(e.args.id) === project.id);
  const claim = events.find((e) => e.name === "PaymentClaimed" && Number(e.args.id) === project.id);

  return (
    <section className="panel" aria-labelledby="details-title">
      <div className="panel-head">
        <div>
          <h2 id="details-title">Détails on-chain</h2>
          <p className="panel-sub">Données publiques enregistrées dans le contrat.</p>
        </div>
      </div>
      <dl className="details-grid">
        <div>
          <dt>Mission</dt>
          <dd>#{project.id}</dd>
        </div>
        <div>
          <dt>Statut</dt>
          <dd>{STATUS_LABELS[project.status]}</dd>
        </div>
        <div>
          <dt>Client</dt>
          <dd>
            <AddressChip address={project.client} />
          </dd>
        </div>
        <div>
          <dt>Freelance</dt>
          <dd>
            <AddressChip address={project.freelancer} />
          </dd>
        </div>
        <div>
          <dt>Arbitre</dt>
          <dd>
            <AddressChip address={arbitrator} />
          </dd>
        </div>
        <div>
          <dt>Montant</dt>
          <dd>{formatEth(project.amount)} ETH</dd>
        </div>
        <div>
          <dt>Créée le</dt>
          <dd>{formatDate(project.createdAt)}</dd>
        </div>
        <div>
          <dt>Acceptée le</dt>
          <dd>{formatDate(project.acceptedAt)}</dd>
        </div>
        <div>
          <dt>Soumise le</dt>
          <dd>{formatDate(project.submittedAt)}</dd>
        </div>
        <div>
          <dt>Livraison</dt>
          <dd>{project.deliveryURI ? <code>{project.deliveryURI}</code> : "—"}</dd>
        </div>
        <div>
          <dt>Litige ouvert par</dt>
          <dd>{project.disputedBy ? <AddressChip address={project.disputedBy} /> : "—"}</dd>
        </div>
        <div>
          <dt>Motif du litige</dt>
          <dd>{dispute?.args?.reason || "—"}</dd>
        </div>
        <div>
          <dt>Paiement réclamé</dt>
          <dd>{claim ? "Oui, après le délai de validation" : "—"}</dd>
        </div>
        <div>
          <dt>Contrat</dt>
          <dd>
            <code>{CONTRACT_ADDRESS}</code>
          </dd>
        </div>
        <div>
          <dt>Réseau</dt>
          <dd>{CHAIN_LABEL}</dd>
        </div>
      </dl>
    </section>
  );
}
