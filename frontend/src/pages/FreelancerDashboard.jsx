import { sameAddress } from "../services/blockchain.js";
import ProjectCard from "../components/ProjectCard.jsx";

export default function FreelancerDashboard({ data, wallet, demoMode, busy, onAction }) {
  const mine = data.projects.filter((p) => sameAddress(p.freelancer, wallet.account));
  const list = demoMode ? data.projects : mine;

  if (!wallet.account && !demoMode) {
    return <p className="empty">Connectez MetaMask avec votre compte freelance pour voir les missions qui vous sont destinées.</p>;
  }

  return (
    <section aria-labelledby="fl-title">
      <h2 id="fl-title" className="section-title">
        {demoMode ? "Toutes les missions (mode test)" : "Missions qui me sont destinées"}
      </h2>
      {list.length === 0 ? (
        <p className="empty">Aucune mission ne vous est destinée pour le moment. Donnez votre adresse Ethereum à un client pour recevoir une mission.</p>
      ) : (
        <div className="stack">
          {list.map((p) => (
            <ProjectCard key={p.id} project={p} account={wallet.account} arbitrator={data.arbitrator} demoMode={demoMode} busy={busy} onAction={onAction} />
          ))}
        </div>
      )}
    </section>
  );
}
