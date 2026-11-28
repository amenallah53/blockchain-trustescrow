import { useCallback, useState } from "react";
import { EXPECTED_CHAIN_ID, explainError, sendTx } from "../services/blockchain.js";

export default function useTransaction(wallet, refresh, showToast) {
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (label, method, args, value, onDone) => {
      if (!wallet.account) {
        showToast("error", "Connectez votre portefeuille pour effectuer cette action.");
        return;
      }
      if (wallet.chainId !== EXPECTED_CHAIN_ID) {
        showToast("error", "Votre portefeuille n'est pas sur le réseau du contrat. Utilisez « Changer de réseau ».");
        return;
      }

      setBusy(true);
      showToast("pending", `${label} : en attente de confirmation…`);
      try {
        await sendTx(method, args, value);
        showToast("success", `${label} : confirmée sur la blockchain.`);
        onDone?.();
        await refresh();
      } catch (err) {
        showToast("error", explainError(err));
      } finally {
        setBusy(false);
      }
    },
    [wallet, refresh, showToast]
  );

  return { busy, run };
}
