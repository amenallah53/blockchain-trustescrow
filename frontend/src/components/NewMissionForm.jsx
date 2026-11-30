import { useState } from "react";

export default function NewMissionForm({ onCreate, busy }) {
  const [freelancer, setFreelancer] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");

  const submit = (e) => {
    e.preventDefault();
    onCreate(
      { freelancer: freelancer.trim(), amount: amount.trim(), description: description.trim() },
      () => {
        setFreelancer("");
        setAmount("");
        setDescription("");
      }
    );
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Adresse du freelance</span>
        <input
          value={freelancer}
          onChange={(e) => setFreelancer(e.target.value)}
          placeholder="0x…"
          spellCheck="false"
          autoComplete="off"
          required
        />
      </label>
      <label className="field field-narrow">
        <span>Montant en ETH</span>
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.5"
          inputMode="decimal"
          autoComplete="off"
          required
        />
      </label>
      <label className="field field-wide">
        <span>Description (publique, sans donnée personnelle)</span>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ex. Création d'un logo"
          required
        />
      </label>
      <p className="notice">Paiement de mission + dépôt d'arbitrage remboursable de 0.025 ETH. Le dépôt est consommé uniquement si un litige est ouvert.</p>
      <div className="form-submit">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          Créer et déposer
        </button>
        <span className="hint">Le montant est déposé dans le contrat dès la création.</span>
      </div>
    </form>
  );
}
