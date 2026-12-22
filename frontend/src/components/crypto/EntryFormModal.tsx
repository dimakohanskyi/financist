import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input, Label, Select } from "@/components/ui/Input";
import { useAccounts } from "@/hooks/useAccounts";
import { useCryptoCoins, useSaveCryptoEntry } from "@/hooks/useCrypto";
import { useTranslation } from "@/lib/i18n";
import type { CryptoEntry, CryptoSide } from "@/types";

interface EntryFormModalProps {
  open: boolean;
  onClose: () => void;
  entry: CryptoEntry | null;
}

// en-CA formats as YYYY-MM-DD in local time; toISOString would give tomorrow late in the evening.
const today = () => new Date().toLocaleDateString("en-CA");

const EMPTY = {
  side: "BUY" as CryptoSide,
  symbol: "",
  coingecko_id: "",
  quantity: "",
  amount: "",
  already_owned: false,
  account_id: "",
  date: today(),
  note: "",
};

export function EntryFormModal({ open, onClose, entry }: EntryFormModalProps) {
  const { t } = useTranslation();
  const { data: accounts = [] } = useAccounts();
  const { data: coins = [] } = useCryptoCoins();
  const save = useSaveCryptoEntry();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      entry
        ? {
            side: entry.side,
            symbol: entry.coin.symbol,
            coingecko_id: entry.coin.coingecko_id,
            quantity: String(entry.quantity),
            amount: String(entry.amount),
            already_owned: entry.already_owned,
            account_id: String(entry.account_id),
            date: entry.date,
            note: entry.note,
          }
        : { ...EMPTY, date: today(), account_id: accounts[0] ? String(accounts[0].id) : "" }
    );
    // Accounts load once; re-running on them would wipe what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry]);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  function setSymbol(e: React.ChangeEvent<HTMLInputElement>) {
    const symbol = e.target.value.toUpperCase();
    // A tracked coin brings its CoinGecko id along, so it's typed once.
    const known = coins.find((c) => c.symbol === symbol);
    setForm((prev) => ({ ...prev, symbol, coingecko_id: known?.coingecko_id ?? "" }));
  }

  const currency = accounts.find((a) => String(a.id) === form.account_id)?.currency ?? "";

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const quantity = Number(form.quantity);
    const amount = Number(form.amount);
    if (!(quantity > 0) || !(amount >= 0)) {
      setError(t("crypto.form.errorPositive"));
      return;
    }
    try {
      await save.mutateAsync({
        id: entry?.id ?? null,
        input: {
          side: form.side,
          symbol: form.symbol.trim(),
          coingecko_id: form.coingecko_id.trim(),
          quantity,
          amount,
          already_owned: form.already_owned,
          account_id: Number(form.account_id),
          date: form.date,
          note: form.note,
        },
      });
      onClose();
    } catch (e) {
      // The backend's reason (e.g. selling more than the account holds) beats a generic message.
      setError(e instanceof Error && e.message ? e.message : t("crypto.form.saveError"));
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={entry ? t("crypto.form.editTitle") : t("crypto.form.newTitle")}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="crypto-side">{t("crypto.form.sideLabel")}</Label>
            <Select id="crypto-side" value={form.side} onChange={set("side")}>
              <option value="BUY">{t("crypto.entries.buy")}</option>
              <option value="SELL">{t("crypto.entries.sell")}</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="crypto-symbol">{t("crypto.form.coinLabel")}</Label>
            <Input
              id="crypto-symbol"
              required
              list="crypto-coins"
              placeholder="BTC"
              autoComplete="off"
              value={form.symbol}
              onChange={setSymbol}
            />
            <datalist id="crypto-coins">
              {coins.map((c) => (
                <option key={c.id} value={c.symbol} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <Label htmlFor="crypto-cg">{t("crypto.form.coingeckoLabel")}</Label>
          <Input id="crypto-cg" placeholder="bitcoin" value={form.coingecko_id} onChange={set("coingecko_id")} />
          <p className="mt-1 text-xs text-text-muted">{t("crypto.form.coingeckoHint")}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="crypto-quantity">{t("crypto.form.quantityLabel")}</Label>
            <Input id="crypto-quantity" type="number" step="any" min="0" required value={form.quantity} onChange={set("quantity")} />
          </div>
          <div>
            <Label htmlFor="crypto-amount">
              {t(form.side === "BUY" ? "crypto.form.paidLabel" : "crypto.form.receivedLabel", { currency })}
            </Label>
            <Input id="crypto-amount" type="number" step="0.01" min="0" required value={form.amount} onChange={set("amount")} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="crypto-account">{t("transactions.form.accountLabel")}</Label>
            <Select id="crypto-account" required value={form.account_id} onChange={set("account_id")}>
              <option value="" disabled>
                {t("transactions.form.selectAccount")}
              </option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="crypto-date">{t("transactions.form.dateLabel")}</Label>
            <Input id="crypto-date" type="date" required value={form.date} onChange={set("date")} />
          </div>
        </div>

        <label className="flex items-start gap-2 text-sm text-text-secondary">
          <input
            type="checkbox"
            className="mt-1"
            checked={form.already_owned}
            onChange={(e) => setForm((prev) => ({ ...prev, already_owned: e.target.checked }))}
          />
          {t("crypto.form.alreadyOwned")}
        </label>

        <div>
          <Label htmlFor="crypto-note">{t("crypto.form.noteLabel")}</Label>
          <Input id="crypto-note" value={form.note} onChange={set("note")} />
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t("common.saving") : t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
