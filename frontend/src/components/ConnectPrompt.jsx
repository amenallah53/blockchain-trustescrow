export default function ConnectPrompt({ onConnect, title = "Connectez votre portefeuille", text }) {
  return (
    <main className="page">
      <section className="panel connect-prompt">
        <h1>{title}</h1>
        <p>{text || "Votre espace s'adapte automatiquement à votre rôle une fois le portefeuille connecté : client, freelance ou arbitre."}</p>
        <button className="btn btn-primary" onClick={onConnect}>
          Connecter le portefeuille
        </button>
      </section>
    </main>
  );
}
