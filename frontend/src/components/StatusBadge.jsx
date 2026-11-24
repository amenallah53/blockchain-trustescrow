import { STATUS_LABELS } from "../services/blockchain.js";

const TONES = ["vault", "progress", "review", "alert", "done", "refund", "muted"];

export default function StatusBadge({ status }) {
  return <span className={`badge badge-${TONES[status]}`}>{STATUS_LABELS[status]}</span>;
}
