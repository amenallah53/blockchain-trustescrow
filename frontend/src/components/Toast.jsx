export default function Toast({ toast, onClose }) {
  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
      <span>{toast.text}</span>
      {toast.kind !== "pending" && (
        <button className="toast-close" onClick={onClose} aria-label="Fermer le message">
          Fermer
        </button>
      )}
    </div>
  );
}
