import { useState } from "react";
import { Link } from "react-router-dom";
import { STATUS_LABELS } from "../services/blockchain.js";
import ProjectCard from "../components/ProjectCard.jsx";
import EventLog from "../components/EventLog.jsx";

const ALL = "all";

export default function Explore({ data, wallet }) {
  const [filter, setFilter] = useState(ALL);

  const counts = STATUS_LABELS.map((_, s) => data.projects.filter((p) => p.status === s).length);
  const projects = filter === ALL ? data.projects : data.projects.filter((p) => String(p.status) === filter);

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>Explorer les missions</h1>
          <p className="page-sub">
            Toutes les missions et tous les événements du contrat sont publics et vérifiables. La consultation ne nécessite pas de portefeuille.
          </p>
        </div>
        {wallet.account && (
          <Link className="btn btn-ghost" to="/app">
            Mon tableau de bord
          </Link>
        )}
      </header>

      <section aria-labelledby="missions-title">
        <div className="panel-head">
          <h2 id="missions-title">Missions ({data.projects.length})</h2>
        </div>

        <div className="filters" role="group" aria-label="Filtrer par statut">
          <button type="button" className={`filter${filter === ALL ? " filter-active" : ""}`} onClick={() => setFilter(ALL)}>
            Toutes <span className="num">{data.projects.length}</span>
          </button>
          {STATUS_LABELS.map((label, s) => (
            <button
              type="button"
              key={label}
              className={`filter${filter === String(s) ? " filter-active" : ""}`}
              onClick={() => setFilter(String(s))}
            >
              {label} <span className="num">{counts[s]}</span>
            </button>
          ))}
        </div>

        {projects.length === 0 ? (
          <p className="empty">
            {data.projects.length === 0
              ? "Aucune mission pour le moment. Connectez votre portefeuille pour créer la première."
              : "Aucune mission dans ce statut."}
          </p>
        ) : (
          <div className="stack">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                account={wallet.account}
                arbitrator={data.arbitrator}
                busy={false}
                onAction={() => {}}
                readOnly
                submissionTimeout={data.submissionTimeout}
                approvalTimeout={data.approvalTimeout}
                now={data.now}
              />
            ))}
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="journal-title">
        <div className="panel-head">
          <div>
            <h2 id="journal-title">Journal des événements</h2>
            <p className="panel-sub">Chaque opération métier émet un événement enregistré sur la blockchain.</p>
          </div>
        </div>
        <EventLog events={data.events} />
      </section>
    </main>
  );
}
