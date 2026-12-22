import { Card, CardContent } from "@/components/ui/Card";
import { formatCurrency, formatSignedCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { CryptoHolding } from "@/types";

export const USD = "USD";
export const pnlColor = (amount: number) => (amount >= 0 ? "var(--success)" : "var(--danger)");

/** "+12.3%" of base, or "" when there is no base. */
export const percent = (amount: number, base: number) =>
  base > 0 ? ` ${amount >= 0 ? "+" : ""}${((amount / base) * 100).toFixed(1)}%` : "";

export function CryptoSummaryCards({ holdings }: { holdings: CryptoHolding[] }) {
  const { t } = useTranslation();
  const invested = holdings.reduce((sum, h) => sum + h.invested, 0);
  const realized = holdings.reduce((sum, h) => sum + h.realized, 0);
  // A coin without a price makes "worth now" unknown rather than silently low.
  const value = holdings.some((h) => h.value === null) ? null : holdings.reduce((sum, h) => sum + (h.value ?? 0), 0);
  const pnl = value === null ? null : value - invested;

  const tiles = [
    { label: t("crypto.summary.invested"), value: formatCurrency(invested, USD) },
    { label: t("crypto.summary.value"), value: value === null ? "—" : formatCurrency(value, USD) },
    {
      label: t("crypto.summary.pnl"),
      value: pnl === null ? "—" : formatSignedCurrency(pnl, USD) + percent(pnl, invested),
      color: pnl === null ? undefined : pnlColor(pnl),
    },
    { label: t("crypto.summary.realized"), value: formatSignedCurrency(realized, USD), color: pnlColor(realized) },
  ];

  return (
    <Card>
      <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2 sm:pt-5 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg border border-border p-3.5">
            <p className="text-xs font-semibold text-text-muted">{tile.label}</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-text-primary" style={{ color: tile.color }}>
              {tile.value}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
