import { Link } from "react-router-dom";
import { STATUS, STATUS_LABELS, formatEth } from "../services/blockchain.js";

const STEPS = [
  {
    title: "Créer et déposer",
    text: "Le client décrit la mission, désigne le freelance et dépose le montant en ETH dans le contrat.",
  },
  {
    title: "Accepter et livrer",
    text: "Le freelance accepte la mission puis soumet une référence de livraison (dépôt, lien, hash).",
  },
  {
    title: "Valider",
    text: "Le client vérifie le travail et libère le paiement d'un seul geste.",
  },
  {
    title: "Litige arbitré",
    text: "En cas de désaccord, l'arbitre tranche et oriente les fonds vers le freelance ou le client.",
  },
];

const GUARANTEES = [
  { title: "Fonds bloqués", text: "Les ETH restent dans le contrat jusqu'à la validation ou la décision de l'arbitre." },
  { title: "Permissions on-chain", text: "Seuls le client, le freelance désigné et l'arbitre peuvent agir sur une mission." },
  { title: "Non dépositaire", text: "Aucun intermédiaire ne détient vos clés ; chaque action est signée dans votre portefeuille." },
  { title: "Traçable", text: "Chaque opération émet un événement consultable publiquement." },
  {
    title: "Périmètre maîtrisé",
    text: "Le contrat ne gère que des ETH natifs : ni token, ni NFT, donc moins de dépendances et de surface d'attaque.",
  },
];

export default function Landing({ data, wallet, onConnect }) {
  const open = data.projects.filter((p) => [STATUS.Created, STATUS.Accepted, STATUS.Submitted, STATUS.Disputed].includes(p.status)).length;

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Escrow décentralisé sur Ethereum</p>
          <h1 className="hero-title">Le client paie, le freelance livre, le contrat tient les fonds.</h1>
          <p className="hero-text">
            TrustEscrow sécurise les paiements entre clients et freelances. L'argent est bloqué dans un smart contract et n'est libéré que selon des
            règles transparentes, sans intermédiaire de confiance.
          </p>
          <div className="hero-actions">
            {wallet.account ? (
              <Link className="btn btn-primary" to="/app">
                Ouvrir mon tableau de bord
              </Link>
            ) : (
              <button className="btn btn-primary" onClick={onConnect}>
                Connecter le portefeuille
              </button>
            )}
            <Link className="btn btn-ghost" to="/explore">
              Explorer les missions
            </Link>
          </div>
        </div>

        <aside className="hero-card" aria-label="Aperçu du contrat">
          <div className="hero-card-row">
            <span className="hero-card-label">Fonds sécurisés</span>
            <span className="hero-card-value num">{formatEth(data.locked)} ETH</span>
          </div>
          <div className="hero-card-row">
            <span className="hero-card-label">Missions ouvertes</span>
            <span className="hero-card-value num">{open}</span>
          </div>
          <div className="hero-card-row">
            <span className="hero-card-label">Missions au total</span>
            <span className="hero-card-value num">{data.projects.length}</span>
          </div>
          <div className="hero-card-flow" aria-hidden="true">
            {[STATUS.Created, STATUS.Accepted, STATUS.Submitted, STATUS.Completed].map((s) => (
              <span key={s} className={`flow-chip flow-${s}`}>
                {STATUS_LABELS[s]}
              </span>
            ))}
          </div>
        </aside>
      </section>

      <section className="landing-section" aria-labelledby="how-title">
        <div className="section-heading">
          <h2 id="how-title">Comment ça marche</h2>
          <p>Quatre étapes, toutes vérifiables sur la blockchain.</p>
        </div>
        <ol className="steps-grid">
          {STEPS.map((step, i) => (
            <li key={step.title} className="step-card">
              <span className="step-index num">{i + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section" aria-labelledby="guarantees-title">
        <div className="section-heading">
          <h2 id="guarantees-title">Pourquoi c'est sûr</h2>
          <p>La confiance vient du code et des permissions, pas d'une promesse.</p>
        </div>
        <ul className="guarantees-grid">
          {GUARANTEES.map((g) => (
            <li key={g.title} className="guarantee-card">
              <h3>{g.title}</h3>
              <p>{g.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-cta" aria-labelledby="cta-title">
        <div>
          <h2 id="cta-title">Prêt à sécuriser votre prochaine mission ?</h2>
          <p>Connectez votre portefeuille pour créer une mission ou suivre vos paiements.</p>
        </div>
        {wallet.account ? (
          <Link className="btn btn-primary" to="/app">
            Ouvrir mon tableau de bord
          </Link>
        ) : (
          <button className="btn btn-primary" onClick={onConnect}>
            Connecter le portefeuille
          </button>
        )}
      </section>
    </main>
  );
}
