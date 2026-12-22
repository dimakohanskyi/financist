package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"github.com/dimakohanskyi/financist/internal/model"
	"github.com/dimakohanskyi/financist/internal/repository"
)

// CryptoService tracks buys and sells per account, valued in USD at each coin's
// last known price. Prices change only when the user sets one or asks for a refresh.
type CryptoService struct {
	repo     *repository.CryptoRepo
	accounts AccountGetter
	rates    RatesSource
	client   *http.Client
	cgBase   string
}

func NewCryptoService(repo *repository.CryptoRepo, accounts AccountGetter, rates RatesSource) *CryptoService {
	return &CryptoService{repo: repo, accounts: accounts, rates: rates, client: &http.Client{Timeout: 15 * time.Second}, cgBase: "https://api.coingecko.com/api/v3/"}
}

func (s *CryptoService) Coin(ctx context.Context, id int64) (model.CryptoCoin, error) {
	return s.repo.GetCoin(ctx, id)
}

func (s *CryptoService) Coins(ctx context.Context) ([]model.CryptoCoin, error) {
	return s.repo.ListCoins(ctx)
}

func (s *CryptoService) Entries(ctx context.Context) ([]model.CryptoEntry, error) {
	return s.repo.ListEntries(ctx)
}

// famousCoins fills the CoinGecko id of a new coin, so these need no typing.
var famousCoins = map[string]string{
	"BTC": "bitcoin", "ETH": "ethereum", "SOL": "solana", "BNB": "binancecoin", "XRP": "ripple",
	"ADA": "cardano", "DOGE": "dogecoin", "TON": "the-open-network", "USDT": "tether", "USDC": "usd-coin",
}

// SaveEntry creates e (e.ID == 0) or overwrites it, converting e.Amount to e.TotalUSD.
// The coin is found by symbol, or created once the entry is valid. A nil coingeckoID
// leaves the coin's id alone; an empty one clears it (a new famous coin still gets its own).
func (s *CryptoService) SaveEntry(ctx context.Context, symbol string, coingeckoID *string, e *model.CryptoEntry) error {
	symbol = strings.ToUpper(strings.TrimSpace(symbol))
	switch {
	case symbol == "":
		return fmt.Errorf("%w: coin is required", ErrInvalid)
	case e.Side != model.CryptoBuy && e.Side != model.CryptoSell:
		return fmt.Errorf("%w: unknown side %q", ErrInvalid, e.Side)
	case e.Quantity <= 0 || e.Amount < 0:
		return fmt.Errorf("%w: quantity must be positive and money can't be negative", ErrInvalid)
	}
	e.EntryDate = model.Day(e.EntryDate)
	if err := s.toUSD(ctx, e); err != nil {
		return err
	}

	coins, err := s.repo.ListCoins(ctx)
	if err != nil {
		return err
	}
	var coin model.CryptoCoin // ID 0 until a new coin is created
	for _, c := range coins {
		if c.Symbol == symbol {
			coin = c
		}
	}
	id := coin.CoingeckoID
	if coingeckoID != nil {
		id = strings.ToLower(strings.TrimSpace(*coingeckoID))
	}
	if coin.ID == 0 && id == "" {
		id = famousCoins[symbol]
	}

	all, err := s.repo.ListEntries(ctx)
	if err != nil {
		return err
	}
	e.CoinID = coin.ID
	if err := checkEntries(append(without(all, e.ID), *e)); err != nil {
		return err
	}
	if e.CoinID, err = s.repo.UpsertCoin(ctx, symbol, id); err != nil {
		return err
	}
	if e.ID == 0 {
		return s.repo.CreateEntry(ctx, e)
	}
	return s.repo.UpdateEntry(ctx, *e)
}

func (s *CryptoService) toUSD(ctx context.Context, e *model.CryptoEntry) error {
	account, err := s.accounts.GetByID(ctx, e.AccountID)
	if err != nil {
		return err
	}
	amount := e.Amount
	if account.Currency != model.BaseCurrency {
		rates, err := s.rates.Rates(ctx)
		if err != nil {
			return err
		}
		if len(rates[account.Currency]) == 0 {
			return fmt.Errorf("%w: no %s exchange rate yet, refresh FX rates in Settings", ErrInvalid, account.Currency)
		}
		amount = rates.ToBase(amount, account.Currency, e.EntryDate)
	}
	e.TotalUSD = float64(amount) / 100
	return nil
}

// DeleteEntry refuses when a later sell would then sell more than is held.
func (s *CryptoService) DeleteEntry(ctx context.Context, id int64) error {
	all, err := s.repo.ListEntries(ctx)
	if err != nil {
		return err
	}
	if err := checkEntries(without(all, id)); err != nil {
		return err
	}
	return s.repo.DeleteEntry(ctx, id)
}

func without(entries []model.CryptoEntry, id int64) []model.CryptoEntry {
	out := make([]model.CryptoEntry, 0, len(entries))
	for _, e := range entries {
		if id == 0 || e.ID != id {
			out = append(out, e)
		}
	}
	return out
}

func checkEntries(entries []model.CryptoEntry) error {
	sort.SliceStable(entries, func(i, j int) bool { return entries[i].EntryDate.Before(entries[j].EntryDate) })
	_, err := cryptoPositions(entries)
	return err
}

func (s *CryptoService) SetPrice(ctx context.Context, coinID int64, price float64) error {
	if price <= 0 {
		return fmt.Errorf("%w: price must be positive", ErrInvalid)
	}
	return s.repo.SetPrice(ctx, coinID, price, time.Now())
}

// RefreshPrices fetches every coin that has a CoinGecko id in one request. Coins CoinGecko
// didn't price keep their old price and are named in the error.
func (s *CryptoService) RefreshPrices(ctx context.Context) error {
	coins, err := s.repo.ListCoins(ctx)
	if err != nil {
		return err
	}
	var ids []string
	for _, c := range coins {
		if c.CoingeckoID != "" {
			ids = append(ids, c.CoingeckoID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	prices, err := s.coinGecko(ctx, ids)
	if err != nil {
		return err
	}
	now := time.Now()
	var missing []string
	for _, c := range coins {
		if c.CoingeckoID == "" {
			continue
		}
		p, ok := prices[c.CoingeckoID]
		if !ok {
			missing = append(missing, fmt.Sprintf("%s (%s)", c.Symbol, c.CoingeckoID))
			continue
		}
		if err := s.repo.SetPrice(ctx, c.ID, p, now); err != nil {
			return err
		}
	}
	if len(missing) > 0 {
		return fmt.Errorf("CoinGecko has no price for %s: check the CoinGecko id", strings.Join(missing, ", "))
	}
	return nil
}

// coinGecko returns id -> USD price.
func (s *CryptoService) coinGecko(ctx context.Context, ids []string) (map[string]float64, error) {
	q := url.Values{"ids": {strings.Join(ids, ",")}, "vs_currencies": {"usd"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.cgBase+"simple/price?"+q.Encode(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("CoinGecko: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("CoinGecko: %s", resp.Status)
	}
	var body map[string]map[string]float64
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("CoinGecko: %w", err)
	}
	out := make(map[string]float64, len(body))
	for id, quotes := range body {
		if p, ok := quotes["usd"]; ok {
			out[id] = p
		}
	}
	return out, nil
}

// CryptoHolding is one coin's or one account's position; exactly one of Coin and AccountID is set.
type CryptoHolding struct {
	Coin      *model.CryptoCoin
	AccountID int64
	model.CryptoPosition
}

// Portfolio returns positions by coin and by account, valued at each coin's stored price.
// A position holding an unpriced coin has no Value.
func (s *CryptoService) Portfolio(ctx context.Context) (byCoin, byAccount []CryptoHolding, err error) {
	entries, err := s.repo.ListEntries(ctx)
	if err != nil {
		return nil, nil, err
	}
	coins, err := s.repo.ListCoins(ctx)
	if err != nil {
		return nil, nil, err
	}
	pos, err := cryptoPositions(entries)
	if err != nil {
		return nil, nil, err
	}
	coinByID := map[int64]*model.CryptoCoin{}
	for i := range coins {
		coinByID[coins[i].ID] = &coins[i]
	}
	coinAgg, accAgg := map[int64]*CryptoHolding{}, map[int64]*CryptoHolding{}
	add := func(agg map[int64]*CryptoHolding, key int64, h CryptoHolding, p model.CryptoPosition, price *float64) {
		a := agg[key]
		if a == nil {
			a = &h
			zero := 0.0
			a.Value = &zero
			agg[key] = a
		}
		a.Quantity += p.Quantity
		a.Invested += p.Invested
		a.Realized += p.Realized
		switch {
		case p.Quantity == 0 || a.Value == nil:
		case price == nil:
			a.Value = nil
		default:
			v := *a.Value + p.Quantity**price
			a.Value = &v
		}
	}
	for k, p := range pos {
		c := coinByID[k.coin]
		add(coinAgg, k.coin, CryptoHolding{Coin: c}, *p, c.PriceUSD)
		add(accAgg, k.account, CryptoHolding{AccountID: k.account}, *p, c.PriceUSD)
	}
	for _, h := range coinAgg {
		byCoin = append(byCoin, *h)
	}
	for _, h := range accAgg {
		byAccount = append(byAccount, *h)
	}
	sort.Slice(byCoin, func(i, j int) bool { return byCoin[i].Invested > byCoin[j].Invested })
	sort.Slice(byAccount, func(i, j int) bool { return byAccount[i].Invested > byAccount[j].Invested })
	return byCoin, byAccount, nil
}

type cryptoKey struct{ account, coin int64 }

// cryptoPositions applies entries, oldest first, at average cost per account and coin.
// A sell of more than that account holds of the coin is an error.
func cryptoPositions(entries []model.CryptoEntry) (map[cryptoKey]*model.CryptoPosition, error) {
	const eps = 1e-9
	out := map[cryptoKey]*model.CryptoPosition{}
	for _, e := range entries {
		k := cryptoKey{e.AccountID, e.CoinID}
		p := out[k]
		if p == nil {
			p = &model.CryptoPosition{}
			out[k] = p
		}
		if e.Side == model.CryptoBuy {
			p.Quantity += e.Quantity
			p.Invested += e.TotalUSD
			continue
		}
		if e.Quantity > p.Quantity*(1+eps)+eps {
			return nil, fmt.Errorf("%w: on %s you sell %g but that account holds only %g of this coin",
				ErrInvalid, e.EntryDate.Format("2006-01-02"), e.Quantity, p.Quantity)
		}
		cost := p.Invested * e.Quantity / p.Quantity
		p.Realized += e.TotalUSD - cost
		p.Invested -= cost
		p.Quantity -= e.Quantity
		if p.Quantity < eps { // float leftovers of a full sell
			p.Quantity, p.Invested = 0, 0
		}
	}
	return out, nil
}
