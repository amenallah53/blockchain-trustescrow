import {
  CHAIN_LABEL,
  CONTRACT_ADDRESS,
  EXPECTED_CHAIN_ID,
  RPC_URL,
  formatEth,
  labelFor,
} from "../services/blockchain.js";

export default function ContractInfo({ arbitrator, locked }) {
  return (
    <section className="panel" aria-labelledby="contract-title">
      <div className="panel-head">
        <div>
          <h2 id="contract-title">Contrat et réseau</h2>
          <p className="panel-sub">Informations publiques utilisées par l'interface.</p>
        </div>
      </div>
      <dl className="details-grid">
        <div>
          <dt>Contrat</dt>
          <dd>
            <code>{CONTRACT_ADDRESS}</code>
          </dd>
        </div>
        <div>
          <dt>Réseau</dt>
          <dd>
            {CHAIN_LABEL} (chain {EXPECTED_CHAIN_ID})
          </dd>
        </div>
        <div>
          <dt>RPC lecture</dt>
          <dd>
            <code>{RPC_URL}</code>
          </dd>
        </div>
        <div>
          <dt>Arbitre</dt>
          <dd>{labelFor(arbitrator)}</dd>
        </div>
        <div>
          <dt>Fonds bloqués</dt>
          <dd>{formatEth(locked)} ETH</dd>
        </div>
      </dl>
    </section>
  );
}
