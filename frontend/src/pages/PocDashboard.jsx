import { useEffect, useState } from "react";
import { formatEther } from "ethers";
import { loadDemoSnapshot, shortAddress, formatEth } from "../services/blockchain.js";

const STATUS = ["Created", "Accepted", "Submitted", "Disputed", "Completed", "Refunded", "Cancelled"];

function ParticipantList({ participants }) {
  return (
    <div className="poc-participants">
      {participants.map((person) => (
        <div className="poc-person" key={person.address}>
          <strong>{person.name}</strong>
          <span>{person.role}</span>
          <code>{shortAddress(person.address)}</code>
          <b>{formatEth(person.balance)} ETH</b>
          {person.withdrawable > 0n && <small>{formatEth(person.withdrawable)} withdrawable</small>}
        </div>
      ))}
    </div>
  );
}

function Lifecycle({ steps, active }) {
  return (
    <div className="poc-lifecycle">
      {steps.map((step, index) => (
        <span key={step} className={index === active ? "poc-step poc-step-active" : "poc-step"}>{step}</span>
      ))}
    </div>
  );
}

export default function PocDashboard() {
  const [snapshot, setSnapshot] = useState(null);

  useEffect(() => {
    let live = true;
    const refresh = async () => {
      try {
        const value = await loadDemoSnapshot();
        if (live) setSnapshot(value);
      } catch (_) {}
    };
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  if (!snapshot) return <main className="page"><p className="notice">Chargement de l'instantané réel depuis le contrat local…</p></main>;

  const normalEvents = snapshot.normal
    ? snapshot.events.filter((event) => Number(event.args?.id) === snapshot.normal.id)
    : [];
  const disputeEvents = snapshot.dispute
    ? snapshot.events.filter((event) => Number(event.args?.id) === snapshot.dispute.id)
    : [];

  const accountRows = (project) => project ? [
    ["Project escrow", `${formatEther(project.amount)} ETH`],
    ["Client deposit", `${formatEther(project.clientDeposit)} ETH`],
    ["Freelancer deposit", `${formatEther(project.freelancerDeposit)} ETH`],
  ] : [];

  return (
    <main className="page poc-page">
      <header className="page-head">
        <div>
          <h1>TrustEscrow — PoC de soutenance</h1>
          <p className="page-sub">Balances et transitions lus en direct depuis le contrat Hardhat local.</p>
        </div>
      </header>

      <section className="panel poc-scenario">
        <div className="panel-head"><div><h2>Scénario A — Mission réussie</h2><p className="panel-sub">1 ETH paiement · 0.025 ETH par partie</p></div></div>
        <ParticipantList participants={snapshot.participants.slice(0, 2)} />
        <Lifecycle steps={["Created","Accepted","Submitted","Completed"]} active={snapshot.normal ? [0,1,2,4].indexOf(snapshot.normal.status) : 0} />
        {snapshot.normal ? (
          <>
            <div className="poc-grid">
              <div><b>Mission</b><strong>#{snapshot.normal.id} · {STATUS[snapshot.normal.status]}</strong></div>
              {accountRows(snapshot.normal).map(([label,value]) => <div key={label}><b>{label}</b><strong>{value}</strong></div>)}
              <div><b>Arbitration reserve</b><strong>{snapshot.normal.arbitrationConsumed ? "0.05 ETH consumed" : snapshot.normal.arbitrationRefunded ? "0 ETH refunded" : `${formatEther(snapshot.normal.clientDeposit + snapshot.normal.freelancerDeposit)} ETH`}</strong></div>
            </div>
            <Timeline events={normalEvents} />
          </>
        ) : <p className="empty">Exécutez <code>npx hardhat run scripts/demo/normal-flow.js --network localhost</code>.</p>}
      </section>

      <section className="panel poc-scenario">
        <div className="panel-head"><div><h2>Scénario B — Litige et jury</h2><p className="panel-sub">Décision Alice par 3 voix contre 2</p></div></div>
        <ParticipantList participants={snapshot.participants} />
        <Lifecycle steps={["Created","Accepted","Submitted","Disputed","Jury Voting","Refunded"]} active={snapshot.dispute ? (snapshot.dispute.status === 5 ? 5 : snapshot.dispute.status === 3 ? 3 : snapshot.dispute.status) : 0} />
        {snapshot.dispute ? (
          <>
            <div className="poc-grid">
              <div><b>Mission</b><strong>#{snapshot.dispute.id} · {STATUS[snapshot.dispute.status]}</strong></div>
              {accountRows(snapshot.dispute).map(([label,value]) => <div key={label}><b>{label}</b><strong>{value}</strong></div>)}
              <div><b>Evidence</b><strong>ipfs://demo-dispute-delivery</strong></div>
              <div><b>Expected vote</b><strong>Alice 3 · Bob 2</strong></div>
            </div>
            <Timeline events={disputeEvents} />
          </>
        ) : <p className="empty">Exécutez <code>npx hardhat run scripts/demo/dispute-flow.js --network localhost</code>.</p>}
      </section>

      <section className="panel">
        <h2>Accounting du contrat</h2>
        <div className="poc-grid">
          <div><b>Project escrow</b><strong>{formatEth(snapshot.locked)} ETH</strong></div>
          <div><b>Arbitration reserve</b><strong>{formatEth(snapshot.reserve)} ETH</strong></div>
        </div>
      </section>
    </main>
  );
}

function Timeline({ events }) {
  if (!events.length) return <p className="empty">Aucune transaction enregistrée pour cette mission.</p>;
  return (
    <div className="poc-timeline">
      {events.slice().reverse().map((event) => (
        <div className="poc-event" key={event.key}>
          <strong>{event.name}</strong>
          <span>bloc {event.blockNumber} · transaction confirmée</span>
          {event.txHash && <a href={`http://127.0.0.1:8545/tx/${event.txHash}`} onClick={(e)=>e.preventDefault()} title={event.txHash}>{event.txHash.slice(0,18)}…</a>}
        </div>
      ))}
    </div>
  );
}
