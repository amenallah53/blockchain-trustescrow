import { STATUS, labelFor, sameAddress } from "../services/blockchain.js";
import ProjectCard from "../components/ProjectCard.jsx";

export default function AdminDashboard({ data, wallet, demoMode, busy, onAction }) {
  const isArbitrator = sameAddress(data.arbitrator, wallet.account);
  const disputes = data.projects.filter((p) => p.status === STATUS.Disputed);
  const others = data.projects.filter((p) => p.status !== STATUS.Disputed);
  const props = { account: wallet.account, arbitrator: data.arbitrator, demoMode, busy, onAction };

  return (
    <>
      <section className="panel" aria-labelledby="arb-title">
        <div className="panel-head">
          <h2 id="arb-title">Arbitre du contrat</h2>
          <p className="panel-sub">
            Adresse désignée au déploiement : <code>{labelFor(data.arbitrator)}</code>. Elle ne peut pas être client ni freelance d'une mission.
          </p>
        </div>
        {!isArbitrator && (
          <p className="notice">
            {wallet.account
              ? "Le compte connecté n'est pas l'arbitre : vous pouvez consulter les litiges mais le contrat refusera toute décision."
              : "Connectez le compte arbitre pour trancher les litiges."}
          </p>
        )}
      </section>

      <section aria-labelledby="disputes-title">
        <h2 id="disputes-title" className="section-title">
          Litiges à trancher ({disputes.length})
        </h2>
        {disputes.length === 0 ? (
          <p className="empty">Aucun litige ouvert. Un litige apparaît ici dès qu'un client ou un freelance conteste une livraison.</p>
        ) : (
          <div className="stack">
            {disputes.map((p) => (
              <ProjectCard key={p.id} project={p} {...props} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="all-title">
        <h2 id="all-title" className="section-title">
          Autres missions
        </h2>
        {others.length === 0 ? (
          <p className="empty">Aucune autre mission.</p>
        ) : (
          <div className="stack">
            {others.map((p) => (
              <ProjectCard key={p.id} project={p} {...props} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
