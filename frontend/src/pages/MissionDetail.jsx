import { Link, useParams } from "react-router-dom";
import ProjectCard from "../components/ProjectCard.jsx";
import ProjectDetails from "../components/ProjectDetails.jsx";
import EventLog from "../components/EventLog.jsx";

export default function MissionDetail({ data, wallet, busy, onAction }) {
  const { id } = useParams();
  const project = data.projects.find((p) => p.id === Number(id));

  if (!project) {
    return (
      <main className="page">
        <div className="panel">
          <h1>Mission introuvable</h1>
          <p className="page-sub">Cette mission n'existe pas ou n'a pas encore été chargée.</p>
          <Link className="btn btn-ghost" to="/app">
            Retour au tableau de bord
          </Link>
        </div>
      </main>
    );
  }

  const projectEvents = data.events.filter((e) => e.args && Number(e.args.id) === project.id);

  return (
    <main className="page">
      <nav className="breadcrumb" aria-label="Fil d'Ariane">
        <Link to="/app">Tableau de bord</Link>
        <span aria-hidden="true">/</span>
        <span>Mission {project.id}</span>
      </nav>

      {!wallet.account && (
        <p className="notice">Connectez votre portefeuille pour agir sur cette mission. La consultation reste possible sans compte.</p>
      )}

      <ProjectCard
        project={project}
        account={wallet.account}
        arbitrator={data.arbitrator}
        busy={busy}
        onAction={onAction}
        showDetailLink={false}
        submissionTimeout={data.submissionTimeout}
        approvalTimeout={data.approvalTimeout}
        now={data.now}
      />

      <ProjectDetails project={project} arbitrator={data.arbitrator} events={projectEvents} />

      <section className="panel" aria-labelledby="mission-events-title">
        <div className="panel-head">
          <div>
            <h2 id="mission-events-title">Événements de la mission</h2>
            <p className="panel-sub">Historique on-chain de cette mission.</p>
          </div>
        </div>
        <EventLog events={projectEvents} />
      </section>
    </main>
  );
}
