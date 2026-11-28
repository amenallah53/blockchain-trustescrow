import { useState } from "react";
import { labelFor } from "../services/blockchain.js";

export default function AddressChip({ address }) {
  const [copied, setCopied] = useState(false);

  if (!address) return <span>—</span>;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <span className="address-chip">
      <span title={address}>{labelFor(address)}</span>
      <button type="button" className="btn-copy" onClick={copy} title="Copier l'adresse">
        {copied ? "Copié" : "Copier"}
      </button>
    </span>
  );
}
