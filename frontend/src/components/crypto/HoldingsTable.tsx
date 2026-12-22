import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useSetCryptoPrice } from "@/hooks/useCrypto";
import { formatCryptoAmount, formatCurrency, formatQuantity, formatSignedCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { CryptoCoin, CryptoHolding } from "@/types";
import { percent, pnlColor, USD } from "./CryptoSummaryCards";

/** The price cell: click to type a price by hand, Enter saves, Escape cancels. */
function PriceCell({ coin }: { coin: CryptoCoin }) {
  const { t } = useTranslation();
  const setPrice = useSetCryptoPrice();
  const [draft, setDraft] = useState<string | null>(null);

  if (draft !== null) {
    const save = () => {
      const price = Number(draft);
      if (price > 0 && price !== coin.price_usd) setPrice.mutate({ coinId: coin.id, price });
      setDraft(null);
    };
    return (
      <Input
        autoFocus
        type="number"
        step="any"
        min="0"
        aria-label={t("crypto.holdings.priceLabel", { coin: coin.symbol })}
        className="ml-auto w-32 text-right"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      title={t("crypto.holdings.editPrice")}
      onClick={() => setDraft(coin.price_usd === null ? "" : String(coin.price_usd))}
      className="rounded px-1 tabular-nums underline decoration-dotted underline-offset-4 hover:bg-surface-2"
    >
      {coin.price_usd === null ? t("crypto.holdings.setPrice") : formatCryptoAmount(coin.price_usd, USD)}
    </button>
  );
}

export function HoldingsTable({ holdings }: { holdings: CryptoHolding[] }) {
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("crypto.holdings.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-gridline text-right text-xs text-text-muted">
                <th className="py-2 pr-3 text-left font-medium">{t("crypto.holdings.colCoin")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.holdings.colQuantity")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.holdings.colInvested")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.holdings.colAvgBuy")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.holdings.colPrice")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.holdings.colValue")}</th>
                <th className="py-2 font-medium">{t("crypto.holdings.colPnl")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gridline text-right tabular-nums">
              {holdings.map((h) => {
                const coin = h.coin!;
                const pnl = h.value === null ? null : h.value - h.invested;
                return (
                  <tr key={coin.id}>
                    <td className="py-3 pr-3 text-left">
                      <span className="font-medium text-text-primary">{coin.symbol}</span>
                      {!coin.coingecko_id && <Badge className="ml-2">{t("crypto.holdings.manual")}</Badge>}
                    </td>
                    <td className="py-3 pr-3">{formatQuantity(h.quantity)}</td>
                    <td className="py-3 pr-3">{formatCurrency(h.invested, USD)}</td>
                    <td className="py-3 pr-3">
                      {h.quantity > 0 ? formatCryptoAmount(h.invested / h.quantity, USD) : "—"}
                    </td>
                    <td className="py-3 pr-3">
                      <PriceCell coin={coin} />
                    </td>
                    <td className="py-3 pr-3">{h.value === null ? "—" : formatCurrency(h.value, USD)}</td>
                    <td className="py-3">
                      {pnl === null || h.quantity === 0 ? (
                        "—"
                      ) : (
                        <span style={{ color: pnlColor(pnl) }}>
                          {formatSignedCurrency(pnl, USD)}
                          {percent(pnl, h.invested)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
