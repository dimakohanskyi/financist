import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { AccountBreakdown } from "@/components/crypto/AccountBreakdown";
import { CryptoSummaryCards } from "@/components/crypto/CryptoSummaryCards";
import { EntriesTable } from "@/components/crypto/EntriesTable";
import { EntryFormModal } from "@/components/crypto/EntryFormModal";
import { HoldingsTable } from "@/components/crypto/HoldingsTable";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { useCryptoEntries, useCryptoPortfolio, useDeleteCryptoEntry, useRefreshCryptoPrices } from "@/hooks/useCrypto";
import { formatTransactionDate, getIntlLocale } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils";
import type { CryptoEntry } from "@/types";

export function CryptoPage() {
  const { t } = useTranslation();
  const { data: entries = [], isLoading } = useCryptoEntries();
  const { data: portfolio } = useCryptoPortfolio();
  const deleteEntry = useDeleteCryptoEntry();
  const refresh = useRefreshCryptoPrices();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CryptoEntry | null>(null);

  const byCoin = portfolio?.by_coin ?? [];
  // Newest price time across coins, shown next to the button.
  const priceTimes = byCoin.map((h) => h.coin?.price_at).filter((p): p is string => !!p);
  const lastPriced = priceTimes.length ? priceTimes.reduce((a, b) => (a > b ? a : b)) : null;

  function openEntry(entry: CryptoEntry | null) {
    setEditing(entry);
    setModalOpen(true);
  }

  async function handleDelete(entry: CryptoEntry) {
    const message = t("crypto.entries.confirmDelete", { coin: entry.coin.symbol, date: formatTransactionDate(entry.date, true) });
    if (await confirmAction(message)) deleteEntry.mutate(entry.id);
  }

  const error = refresh.error ?? deleteEntry.error;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {lastPriced && (
          <span className="mr-auto text-sm text-text-muted">
            {t("crypto.pricesAsOf", {
              time: new Intl.DateTimeFormat(getIntlLocale(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(lastPriced)),
            })}
          </span>
        )}
        {entries.length > 0 && (
          <Button variant="secondary" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
            <RefreshCw size={16} className={refresh.isPending ? "animate-spin" : undefined} />
            {refresh.isPending ? t("crypto.refreshing") : t("crypto.refresh")}
          </Button>
        )}
        <Button onClick={() => openEntry(null)}>
          <Plus size={16} />
          {t("crypto.addEntry")}
        </Button>
      </div>

      {error && <p className="text-sm text-danger">{error.message}</p>}

      {isLoading ? (
        <p className="py-10 text-center text-sm text-text-muted">{t("common.loading")}</p>
      ) : entries.length === 0 ? (
        <Card>
          <CardContent>
            <p className="py-10 text-center text-sm text-text-muted">{t("crypto.empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <CryptoSummaryCards holdings={byCoin} />
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <HoldingsTable holdings={byCoin} />
            </div>
            <AccountBreakdown holdings={portfolio?.by_account ?? []} />
          </div>
          <EntriesTable entries={entries} onEdit={openEntry} onDelete={handleDelete} />
        </>
      )}

      <EntryFormModal open={modalOpen} onClose={() => setModalOpen(false)} entry={editing} />
    </div>
  );
}
