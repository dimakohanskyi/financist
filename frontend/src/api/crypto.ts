import { fromCents, gql, toCents, toDate, toId, toIdOrNull, toTime } from "@/api/client";
import type { CryptoCoin, CryptoEntry, CryptoEntryInput, CryptoHolding, CryptoPortfolio } from "@/types";

interface GqlCoin {
  id: string;
  symbol: string;
  coingeckoId: string;
  priceUsd: number | null;
  priceAt: string | null;
}

interface GqlEntry {
  id: string;
  coin: GqlCoin;
  accountId: string;
  side: CryptoEntry["side"];
  quantity: number;
  amount: number;
  totalUsd: number;
  alreadyOwned: boolean;
  date: string;
  note: string;
}

interface GqlHolding {
  coin: GqlCoin | null;
  accountId: string | null;
  quantity: number;
  invested: number;
  realized: number;
  value: number | null;
}

const COIN_FIELDS = "id symbol coingeckoId priceUsd priceAt";
const ENTRY_FIELDS = `id coin { ${COIN_FIELDS} } accountId side quantity amount totalUsd alreadyOwned date note`;
const HOLDING_FIELDS = `coin { ${COIN_FIELDS} } accountId quantity invested realized value`;

const mapCoin = (c: GqlCoin): CryptoCoin => ({
  id: toId(c.id),
  symbol: c.symbol,
  coingecko_id: c.coingeckoId,
  price_usd: c.priceUsd,
  price_at: c.priceAt,
});

const mapEntry = (e: GqlEntry): CryptoEntry => ({
  id: toId(e.id),
  coin: mapCoin(e.coin),
  account_id: toId(e.accountId),
  side: e.side,
  quantity: e.quantity,
  amount: fromCents(e.amount),
  total_usd: e.totalUsd,
  already_owned: e.alreadyOwned,
  date: toDate(e.date),
  note: e.note,
});

const mapHolding = (h: GqlHolding): CryptoHolding => ({
  coin: h.coin ? mapCoin(h.coin) : null,
  account_id: toIdOrNull(h.accountId),
  quantity: h.quantity,
  invested: h.invested,
  realized: h.realized,
  value: h.value,
});

export async function fetchCryptoEntries() {
  const data = await gql<{ cryptoEntries: GqlEntry[] }>(`{ cryptoEntries { ${ENTRY_FIELDS} } }`);
  return data.cryptoEntries.map(mapEntry);
}

export async function fetchCryptoCoins() {
  const data = await gql<{ cryptoCoins: GqlCoin[] }>(`{ cryptoCoins { ${COIN_FIELDS} } }`);
  return data.cryptoCoins.map(mapCoin);
}

export async function fetchCryptoPortfolio(): Promise<CryptoPortfolio> {
  const data = await gql<{ cryptoPortfolio: { byCoin: GqlHolding[]; byAccount: GqlHolding[] } }>(
    `{ cryptoPortfolio { byCoin { ${HOLDING_FIELDS} } byAccount { ${HOLDING_FIELDS} } } }`
  );
  return {
    by_coin: data.cryptoPortfolio.byCoin.map(mapHolding),
    by_account: data.cryptoPortfolio.byAccount.map(mapHolding),
  };
}

const entryInput = (input: CryptoEntryInput) => ({
  symbol: input.symbol,
  coingeckoId: input.coingecko_id,
  accountId: input.account_id,
  side: input.side,
  quantity: input.quantity,
  amount: toCents(input.amount),
  alreadyOwned: input.already_owned,
  date: toTime(input.date),
  note: input.note,
});

export async function saveCryptoEntry(id: number | null, input: CryptoEntryInput) {
  if (id === null) {
    await gql(`mutation($input: CryptoEntryInput!) { addCryptoEntry(input: $input) { id } }`, {
      input: entryInput(input),
    });
  } else {
    await gql(`mutation($id: ID!, $input: CryptoEntryInput!) { updateCryptoEntry(id: $id, input: $input) { id } }`, {
      id,
      input: entryInput(input),
    });
  }
}

export async function deleteCryptoEntry(id: number) {
  await gql(`mutation($id: ID!) { deleteCryptoEntry(id: $id) }`, { id });
}

export async function setCryptoPrice(coinId: number, priceUsd: number) {
  await gql(`mutation($coinId: ID!, $priceUsd: Float!) { setCryptoPrice(coinId: $coinId, priceUsd: $priceUsd) { id } }`, {
    coinId,
    priceUsd,
  });
}

export async function refreshCryptoPrices() {
  await gql(`mutation { refreshCryptoPrices }`);
}
