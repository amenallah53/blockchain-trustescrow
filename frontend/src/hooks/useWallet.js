import { useCallback, useEffect, useState } from "react";
import {
  EXPECTED_CHAIN_ID,
  connectWallet,
  currentWallet,
  ensureNetwork,
  explainError,
  onWalletChange,
} from "../services/blockchain.js";

export default function useWallet(onError) {
  const [wallet, setWallet] = useState({ account: null, chainId: null });

  const sync = useCallback(async () => {
    try {
      setWallet(await currentWallet());
    } catch {
      setWallet({ account: null, chainId: null });
    }
  }, []);

  useEffect(() => {
    sync();
    return onWalletChange(sync);
  }, [sync]);

  const connect = useCallback(async () => {
    try {
      const connected = await connectWallet();
      setWallet(connected);
      if (connected.chainId !== EXPECTED_CHAIN_ID) {
        await ensureNetwork();
        await sync();
      }
      return connected;
    } catch (err) {
      onError?.(explainError(err));
      throw err;
    }
  }, [onError, sync]);

  const switchNetwork = useCallback(async () => {
    try {
      await ensureNetwork();
      await sync();
    } catch (err) {
      onError?.(explainError(err));
      throw err;
    }
  }, [onError, sync]);

  return { wallet, connect, switchNetwork, sync };
}
