import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { STATUS, formatEth, sameAddress } from "../services/blockchain.js";
import ProjectCard from "../components/ProjectCard.jsx";
import NewMissionForm from "../components/NewMissionForm.jsx";
import EventLog from "../components/EventLog.jsx";
import ContractInfo from "../components/ContractInfo.jsx";
import ConnectPrompt from "../components/ConnectPrompt.jsx";

const OPEN_STATUSES = [STATUS.Created, STATUS.Accepted, STATUS.Submitted, STATUS.Disputed];

function sumEth(projects) {
  const total = projects.reduce((acc, p) => acc + p.amount, 0n);
  return formatEth(total);
}

export default function Dashboard({ data, wallet, roles, busy, onAction, onCreate, onConnect }) {
  const [showForm, setShowForm] = useState(false);

  const { myClient, myFreelance, myEvents } = useMemo(() => {
    if (!wallet.account) return { myClient: [], myFreelance: [], myEvents: [] };
    const myClient = data.projects.filter((p) => sameAddress(p.client, wallet.account));
    const myFreelance = data.projects.filter((p) => sameAddress(p.freelancer, wallet.account));
    const ids = new Set([...myClient, ...myFreelance].map((p) => p.id));
    const myEvents = data.events.filter((e) => e.args && e.args.id !== undefined && ids.has(Number(e.args.id)));
    return { myClient, myFreelance, myEvents };
  }, [data.projects, data.events, wallet.account]);

  if (!wallet.account) {
    return <ConnectPrompt onConnect={onConnect} />;
  }

  const disputes = data.projects.filter((p) => p.status === STATUS.Disputed);
  const clientLocked = myClient.filter((p) => OPEN_STATUSES.includes(p.status));
  const freelanceOpen = myFreelance.filter((p) => OPEN_STATUSES.includes(p.status));
  const canCreate = !roles.arbitrator;
  const formOpen = canCreate && (showForm || myClient.length === 0);

  const cardProps = {
    account: wallet.account,
    arbitrator: data.arbitrator,
    busy,
    onAction,
    submissionTimeout: data.submissionTimeout,
    approvalTimeout: data.approvalTimeout,
    now: data.now,
  };

  return (
    <main className="page">
      <header className="page-head">
        <div>
          <h1>Mon tableau de bord</h1>
          <p className="page-sub">
            Espace adapté à votre compte : les missions et actions affichées sont celles que vous êtes autorisé à traiter.
          </p>
        </div>
      </header>

      <section className="stats" aria-label="Résumé de mon activité">
        <div className="stat">
          <span className="stat-label">Missions comme client</span>
          <span className="stat-value num">{myClient.length}</span>
          <span className="stat-note">{sumEth(clientLocked)} ETH actuellement bloqués</span>
        </div>
        <div className="stat">
          <span className="stat-label">Missions comme freelance</span>
          <span className="stat-value num">{myFreelance.length}</span>
          <span className="stat-note">{sumEth(freelanceOpen)} ETH en cours</span>
        </div>
        {roles.arbitrator && (
          <div className="stat">
            <span className="stat-label">Litiges à trancher</span>
            <span className="stat-value num">{disputes.length}</span>
            <span className="stat-note">Vous êtes l'arbitre du contrat</span>
          </div>
        )}
      </section>

      {canCreate && (
        <section className="panel" aria-labelledby="new-title">
          <div className="panel-head">
            <div>
              <h2 id="new-title">Créer une mission</h2>
              <p className="panel-sub">Le montant est déposé dans le contrat dès la création. Vous le récupérez si le freelance n'a pas accepté.</p>
            </div>
            {!formOpen && (
              <button className="btn btn-ghost" onClick={() => setShowForm(true)}>
                Nouvelle mission
              </button>
            )}
          </div>
          {formOpen ? (
            <NewMissionForm onCreate={onCreate} busy={busy} />
          ) : (
            <p className="empty">Cliquez sur « Nouvelle mission » pour déposer un nouveau paiement.</p>
          )}
        </section>
      )}

      <section aria-labelledby="client-title">
        <h2 id="client-title" className="section-title">
          Mes missions de client ({myClient.length})
        </h2>
        {myClient.length === 0 ? (
          <p className="empty">Vous n'avez pas encore créé de mission. Utilisez le formulaire ci-dessus pour déposer votre premier paiement.</p>
        ) : (
          <div className="stack">
            {myClient.map((p) => (
              <ProjectCard key={p.id} project={p} {...cardProps} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="freelance-title">
        <h2 id="freelance-title" className="section-title">
          Missions à réaliser ({myFreelance.length})
        </h2>
        {myFreelance.length === 0 ? (
          <p className="empty">Aucune mission ne vous est destinée pour le moment. Communiquez votre adresse à un client pour en recevoir une.</p>
        ) : (
          <div className="stack">
            {myFreelance.map((p) => (
              <ProjectCard key={p.id} project={p} {...cardProps} />
            ))}
          </div>
        )}
      </section>

      {roles.arbitrator && (
        <section aria-labelledby="arbitration-title">
          <h2 id="arbitration-title" className="section-title">
            Litiges à trancher ({disputes.length})
          </h2>
          {disputes.length === 0 ? (
            <p className="empty">Aucun litige ouvert. Un litige apparaît ici dès qu'un client ou un freelance conteste une livraison.</p>
          ) : (
            <div className="stack">
              {disputes.map((p) => (
                <ProjectCard key={p.id} project={p} {...cardProps} />
              ))}
            </div>
          )}
        </section>
      )}

      <section className="panel" aria-labelledby="activity-title">
        <div className="panel-head">
          <div>
            <h2 id="activity-title">Mon activité</h2>
            <p className="panel-sub">Les derniers événements liés à vos missions.</p>
          </div>
          <Link className="btn btn-small btn-ghost" to="/explore">
            Tout le journal
          </Link>
        </div>
        <EventLog events={myEvents} limit={8} />
      </section>

      <ContractInfo arbitrator={data.arbitrator} locked={data.locked} />
    </main>
  );
}
