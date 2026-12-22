package service

import (
	"context"
	"testing"
	"time"

	"github.com/dimakohanskyi/financist/internal/model"
	"github.com/dimakohanskyi/financist/internal/repository"
)

func TestCryptoPositionsAverageCost(t *testing.T) {
	day := func(d int) time.Time { return time.Date(2026, 1, d, 0, 0, 0, 0, time.UTC) }
	entries := []model.CryptoEntry{
		{AccountID: 1, CoinID: 1, Side: model.CryptoBuy, Quantity: 2, TotalUSD: 200, EntryDate: day(1)},
		{AccountID: 1, CoinID: 1, Side: model.CryptoBuy, Quantity: 2, TotalUSD: 400, EntryDate: day(2)},
		{AccountID: 1, CoinID: 1, Side: model.CryptoSell, Quantity: 1, TotalUSD: 300, EntryDate: day(3)},
	}
	pos, err := cryptoPositions(entries)
	if err != nil {
		t.Fatal(err)
	}
	if p := pos[cryptoKey{1, 1}]; p.Quantity != 3 || p.Invested != 450 || p.Realized != 150 {
		t.Fatalf("got %+v", p)
	}
	// Selling from an account that never bought the coin fails.
	entries = append(entries, model.CryptoEntry{AccountID: 2, CoinID: 1, Side: model.CryptoSell, Quantity: 1, EntryDate: day(4)})
	if _, err := cryptoPositions(entries); err == nil {
		t.Fatal("oversell accepted")
	}
}

func TestCryptoSaveEntry(t *testing.T) {
	db, ctx := newTestDB(t), context.Background()
	accounts := repository.NewAccountRepo(db)
	if err := accounts.Create(ctx, &model.Account{Name: "Main", AccountType: "checking", Currency: "USD"}); err != nil {
		t.Fatal(err)
	}
	svc := NewCryptoService(repository.NewCryptoRepo(db), accounts, nil)
	sell := &model.CryptoEntry{AccountID: 1, Side: model.CryptoSell, Quantity: 1, Amount: 100, EntryDate: time.Now()}
	if err := svc.SaveEntry(ctx, "eth", nil, sell); err == nil {
		t.Fatal("oversell accepted")
	}
	if coins, _ := svc.Coins(ctx); len(coins) != 0 {
		t.Fatalf("rejected entry left %+v", coins)
	}
	buy := &model.CryptoEntry{AccountID: 1, Side: model.CryptoBuy, Quantity: 2, Amount: 25000, EntryDate: time.Now()}
	if err := svc.SaveEntry(ctx, "eth", nil, buy); err != nil {
		t.Fatal(err)
	}
	coins, err := svc.Coins(ctx)
	if err != nil || len(coins) != 1 || coins[0].CoingeckoID != "ethereum" || buy.TotalUSD != 250 {
		t.Fatalf("coins %+v, usd %v, err %v", coins, buy.TotalUSD, err)
	}
	reports := NewReportService(repository.NewTransactionRepo(db), accounts, repository.NewCategoryRepo(db),
		repository.NewAssetRepo(db), repository.NewSettingsRepo(db), nil).WithCrypto(svc, noRates{})
	// 250 left the account and is held as ETH at cost, then at its price of 2 x 200
	for _, want := range []int64{0, 15000} {
		nw, err := reports.NetWorth(ctx, "last_30_days")
		if err != nil || nw.Current != want {
			t.Fatalf("net worth %d, want %d, err %v", nw.Current, want, err)
		}
		if err := svc.SetPrice(ctx, coins[0].ID, 200); err != nil {
			t.Fatal(err)
		}
	}
}

type noRates struct{}

func (noRates) Rates(context.Context) (model.Rates, error) { return nil, nil }
