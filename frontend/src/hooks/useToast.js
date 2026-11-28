import { useCallback, useState } from "react";

export default function useToast() {
  const [toast, setToast] = useState(null);

  const show = useCallback((kind, text) => setToast({ kind, text }), []);
  const clear = useCallback(() => setToast(null), []);

  return { toast, show, clear };
}
