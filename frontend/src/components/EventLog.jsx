import { formatEth, labelFor, shortAddress } from "../services/blockchain.js";

function describe(e) {
  const a = e.args;
  switch (e.name) {
    case "ProjectCreated":
      return `Mission #${a.id} créée par ${labelFor(a.client)} pour ${labelFor(a.freelancer)} : ${formatEth(a.amount)} ETH déposés.`;
    case "ProjectAccepted":
      return `Mission #${a.id} acceptée par ${labelFor(a.freelancer)}.`;
    case "WorkSubmitted":
      return `Mission #${a.id} : travail soumis (${a.deliveryURI}).`;
    case "DisputeRaised":
      return `Mission #${a.id} : litige ouvert par ${labelFor(a.by)} (${a.reason || "sans motif"}).`;
    case "DisputeResolved":
      return `Mission #${a.id} : l'arbitre ${a.freelancerPaid ? "donne raison au freelance" : "donne raison au client"}.`;
    case "PaymentReleased":
      return `Mission #${a.id} : ${formatEth(a.amount)} ETH versés à ${labelFor(a.freelancer)}.`;
    case "PaymentClaimed":
      return `Mission #${a.id} : paiement réclamé par ${labelFor(a.freelancer)} après le délai de validation (${formatEth(a.amount)} ETH).`;
    case "ProjectRefunded":
      return `Mission #${a.id} : ${formatEth(a.amount)} ETH remboursés à ${labelFor(a.client)}.`;
    case "ProjectCancelled":
      return `Mission #${a.id} annulée : ${formatEth(a.amount)} ETH rendus à ${labelFor(a.client)}.`;
    default:
      return e.name;
  }
}

export default function EventLog({ events, limit }) {
  const list = limit ? events.slice(0, limit) : events;
  if (list.length === 0) {
    return <p className="empty">Aucune opération enregistrée. Créez une mission pour voir apparaître les événements du contrat.</p>;
  }
  return (
    <ul className="events">
      {list.map((e) => (
        <li key={e.key} className="event">
          <span className="event-name">{e.name}</span>
          <span className="event-text">{describe(e)}</span>
          <span className="event-meta" title={e.txHash}>
            bloc {e.blockNumber}, tx {shortAddress(e.txHash)}
          </span>
        </li>
      ))}
    </ul>
  );
}
