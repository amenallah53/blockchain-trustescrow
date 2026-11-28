import { useCallback, useEffect, useState } from "react";
import { hasDeployment, loadAll } from "../services/blockchain.js";

const EMPTY = {
  projects: [],
  events: [],
  arbitrator: null,
  locked: 0n,
  submissionTimeout: 0,
  approvalTimeout: 0,
  now: Math.floor(Date.now() / 1000),
};

export default function useEscrowData() {
  const [data, setData] = useState(EMPTY);
  const [loadError, setLoadError] = useState(null);

  const refresh = useCallback(async () => {
    if (!hasDeployment()) return;
    try {
      setData(await loadAll());
      setLoadError(null);
    } catch (err) {
      setLoadError(err);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  return { data, loadError, refresh };
}
