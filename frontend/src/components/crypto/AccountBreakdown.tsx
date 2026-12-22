import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAccounts } from "@/hooks/useAccounts";
import { formatCurrency, formatSignedCurrency } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { CryptoHolding } from "@/types";
import { pnlColor, USD } from "./CryptoSummaryCards";

export function AccountBreakdown({ holdings }: { holdings: CryptoHolding[] }) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useAccounts(true);
  const total = holdings.reduce((sum, h) => sum + h.invested, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("crypto.accounts.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {holdings.map((h) => {
          const account = accounts.find((a) => a.id === h.account_id);
          const pnl = h.value === null ? null : h.value - h.invested;
          return (
            <div key={h.account_id} className="space-y-1.5">
              <div className="flex justify-between gap-3 text-sm tabular-nums">
                <span className="truncate text-text-primary">{account?.name ?? `#${h.account_id}`}</span>
                <span className="shrink-0 text-text-secondary">
                  {formatCurrency(h.invested, USD)}
                  {pnl !== null && (
                    <span className="ml-2 font-medium" style={{ color: pnlColor(pnl) }}>
                      {formatSignedCurrency(pnl, USD)}
                    </span>
                  )}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface-2">
                <div
                  className="h-2 rounded-full"
                  style={{
                    width: `${total > 0 ? (h.invested / total) * 100 : 0}%`,
                    background: account?.color ?? "var(--series-1)",
                  }}
                />
              </div>
            </div>
          );
        })}
        <p className="text-xs text-text-muted">{t("crypto.accounts.hint")}</p>
      </CardContent>
    </Card>
  );
}
