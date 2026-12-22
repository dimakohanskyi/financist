import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteCryptoEntry,
  fetchCryptoCoins,
  fetchCryptoEntries,
  fetchCryptoPortfolio,
  refreshCryptoPrices,
  saveCryptoEntry,
  setCryptoPrice,
} from "@/api/crypto";
import type { CryptoEntryInput } from "@/types";

// Entries move account balances and net worth, so everything goes stale.
function useCryptoMutation<T>(fn: (arg: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries() });
}

export function useCryptoEntries() {
  return useQuery({ queryKey: ["crypto", "entries"], queryFn: fetchCryptoEntries });
}

export function useCryptoCoins() {
  return useQuery({ queryKey: ["crypto", "coins"], queryFn: fetchCryptoCoins });
}

export function useCryptoPortfolio() {
  return useQuery({ queryKey: ["crypto", "portfolio"], queryFn: fetchCryptoPortfolio });
}

export function useSaveCryptoEntry() {
  return useCryptoMutation(({ id, input }: { id: number | null; input: CryptoEntryInput }) => saveCryptoEntry(id, input));
}

export function useDeleteCryptoEntry() {
  return useCryptoMutation(deleteCryptoEntry);
}

export function useSetCryptoPrice() {
  return useCryptoMutation(({ coinId, price }: { coinId: number; price: number }) => setCryptoPrice(coinId, price));
}

export function useRefreshCryptoPrices() {
  // Even a partial failure (one unknown CoinGecko id) has saved the other prices.
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: refreshCryptoPrices,
    onSettled: () => queryClient.invalidateQueries(),
  });
}
