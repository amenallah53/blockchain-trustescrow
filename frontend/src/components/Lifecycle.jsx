import { STATUS } from "../services/blockchain.js";

const STEPS = ["Créée", "Acceptée", "Livrée", "Payée"];

/**
 * Frise du cycle de vie d'une mission (machine à états du contrat).
 * Les états terminaux alternatifs remplacent la dernière étape.
 */
export default function Lifecycle({ status }) {
  let reached; // index de la dernière étape atteinte
  let last = { label: STEPS[3], tone: "" };

  switch (status) {
    case STATUS.Created:
      reached = 0;
      break;
    case STATUS.Accepted:
      reached = 1;
      break;
    case STATUS.Submitted:
      reached = 2;
      break;
    case STATUS.Disputed:
      reached = 2;
      last = { label: "Litige", tone: "alert" };
      break;
    case STATUS.Refunded:
      reached = 3;
      last = { label: "Remboursée", tone: "refund" };
      break;
    case STATUS.Cancelled:
      reached = 3;
      last = { label: "Annulée", tone: "muted" };
      break;
    default:
      reached = 3; // Completed
  }

  const steps = [...STEPS.slice(0, 3), last.label];
  return (
    <ol className="lifecycle" aria-label="Avancement de la mission">
      {steps.map((label, i) => {
        const state = i < reached ? "done" : i === reached ? "current" : "todo";
        const isLast = i === 3;
        const tone = isLast && (state !== "todo" || status === STATUS.Disputed) ? last.tone : "";
        const cls = `step step-${state}${tone ? ` step-${tone}` : ""}${isLast && status === STATUS.Disputed ? " step-pending" : ""}`;
        return (
          <li key={label} className={cls} aria-current={state === "current" ? "step" : undefined}>
            <span className="step-dot" aria-hidden="true" />
            <span className="step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
