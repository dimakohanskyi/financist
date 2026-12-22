import { Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { useAccounts } from "@/hooks/useAccounts";
import { formatCurrency, formatQuantity, formatTransactionDate } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { CryptoEntry } from "@/types";
import { USD } from "./CryptoSummaryCards";

interface EntriesTableProps {
  entries: CryptoEntry[];
  onEdit: (entry: CryptoEntry) => void;
  onDelete: (entry: CryptoEntry) => void;
}

export function EntriesTable({ entries, onEdit, onDelete }: EntriesTableProps) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useAccounts(true);

  const currencyOf = (e: CryptoEntry) => accounts.find((a) => a.id === e.account_id)?.currency;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("crypto.entries.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-gridline text-left text-xs text-text-muted">
                <th className="py-2 pr-3 font-medium">{t("crypto.entries.colDate")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.entries.colSide")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.holdings.colCoin")}</th>
                <th className="py-2 pr-3 text-right font-medium">{t("crypto.holdings.colQuantity")}</th>
                <th className="py-2 pr-3 text-right font-medium">{t("crypto.entries.colAmount")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.entries.colAccount")}</th>
                <th className="py-2 pr-3 font-medium">{t("crypto.entries.colNote")}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gridline">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap py-2.5 pr-3">{formatTransactionDate(e.date, true)}</td>
                  <td className="py-2.5 pr-3" style={{ color: e.side === "SELL" ? "var(--danger)" : undefined }}>
                    {e.side === "BUY" ? t("crypto.entries.buy") : t("crypto.entries.sell")}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-text-primary">{e.coin.symbol}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{formatQuantity(e.quantity)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">
                    {formatCurrency(e.amount, currencyOf(e) ?? USD)}
                    {(currencyOf(e) ?? USD) !== USD && (
                      <span className="block text-xs text-text-muted">{formatCurrency(e.total_usd, USD)}</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    {accounts.find((a) => a.id === e.account_id)?.name ?? `#${e.account_id}`}
                    {e.already_owned && <span className="block text-xs text-text-muted">{t("crypto.entries.offBalance")}</span>}
                  </td>
                  <td className="max-w-48 truncate py-2.5 pr-3 text-text-muted">{e.note}</td>
                  <td className="py-2.5 text-right">
                    <span className="inline-flex gap-1">
                      <button
                        type="button"
                        aria-label={t("common.edit")}
                        onClick={() => onEdit(e)}
                        className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={t("common.delete")}
                        onClick={() => onDelete(e)}
                        className="rounded-md p-1.5 text-text-muted hover:bg-surface-2 hover:text-danger"
                      >
                        <Trash2 size={15} />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
