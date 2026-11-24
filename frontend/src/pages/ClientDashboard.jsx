import { useState } from "react";
import { TEST_ACCOUNTS, EXPECTED_CHAIN_ID, sameAddress } from "../services/blockchain.js";
import ProjectCard from "../components/ProjectCard.jsx";

export default function ClientDashboard({ data, wallet, demoMode, busy, onAction, onCreate }) {
  const [freelancer, setFreelancer] = useState("");
  const [amount, setAmount] = useState("1");
  const [description, setDescription] = useState("");

  const mine = data.projects.filter((p) => sameAddress(p.client, wallet.account));
  const list = demoMode ? data.projects : mine;

  const submit = (e) => {
    e.preventDefault();
    onCreate({ freelancer: freelancer.trim(), amount: amount.trim(), description: description.trim() }, () => setDescription(""));
  };

  return (
    <>
      <section className="panel" aria-labelledby="new-title">
        <div className="panel-head">
          <h2 id="new-title">Nouvelle mission</h2>
          <p className="panel-sub">Le montant est déposé dans le contrat dès la création. Vous le récupérez si le freelance n'a pas accepté.</p>
        </div>
        <form className="form" onSubmit={submit}>
          <label className="field">
            <span>Adresse du freelance</span>
            <input value={freelancer} onChange={(e) => setFreelancer(e.target.value)} placeholder="0x…" spellCheck="false" required />
            {EXPECTED_CHAIN_ID === 31337 && (
              <span className="quick">
                Remplir avec :{" "}
                {TEST_ACCOUNTS.slice(1).map((a) => (
                  <button type="button" key={a.address} className="link" onClick={() => setFreelancer(a.address)}>
                    {a.name}
                  </button>
                ))}
              </span>
            )}
          </label>
          <label className="field field-narrow">
            <span>Montant en ETH</span>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
          </label>
          <label className="field field-wide">
            <span>Description (sans donnée personnelle, elle sera publique)</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex. Création d'un logo" required />
          </label>
          <div className="form-submit">
            <button className="btn btn-primary" type="submit" disabled={busy || !wallet.account}>
              Créer et déposer {amount || "0"} ETH
            </button>
            {!wallet.account && <span className="hint">Connectez MetaMask pour créer une mission.</span>}
          </div>
        </form>
      </section>

      <section aria-labelledby="mine-title">
        <h2 id="mine-title" className="section-title">
          {demoMode ? "Toutes les missions (mode test)" : "Mes missions de client"}
        </h2>
        {list.length === 0 ? (
          <p className="empty">Vous n'avez pas encore créé de mission. Remplissez le formulaire ci-dessus pour déposer votre premier paiement.</p>
        ) : (
          <div className="stack">
            {list.map((p) => (
              <ProjectCard key={p.id} project={p} account={wallet.account} arbitrator={data.arbitrator} demoMode={demoMode} busy={busy} onAction={onAction} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
