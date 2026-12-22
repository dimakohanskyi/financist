package graph

import (
	"context"
	"strconv"
	"strings"

	"github.com/dimakohanskyi/financist/internal/graph/model"
	domain "github.com/dimakohanskyi/financist/internal/model"
	"github.com/dimakohanskyi/financist/internal/service"
)

func (r *mutationResolver) saveCryptoEntry(ctx context.Context, id int64, in model.CryptoEntryInput) (*model.CryptoEntry, error) {
	accountID, err := parseID(in.AccountID)
	if err != nil {
		return nil, err
	}
	e := domain.CryptoEntry{
		ID:        id,
		AccountID: accountID,
		Side:      strings.ToLower(string(in.Side)),
		Quantity:  in.Quantity,
		Amount:    int64(in.Amount),
		EntryDate: in.Date,
	}
	if in.Note != nil {
		e.Note = strings.TrimSpace(*in.Note)
	}
	e.AlreadyOwned = in.AlreadyOwned != nil && *in.AlreadyOwned
	if err := r.Crypto.SaveEntry(ctx, in.Symbol, in.CoingeckoID, &e); err != nil {
		return nil, err
	}
	c, err := r.Crypto.Coin(ctx, e.CoinID)
	if err != nil {
		return nil, err
	}
	return toCryptoEntry(&e, &c), nil
}
func toCryptoCoin(c *domain.CryptoCoin) *model.CryptoCoin {
	return &model.CryptoCoin{
		ID:          strconv.FormatInt(c.ID, 10),
		Symbol:      c.Symbol,
		CoingeckoID: c.CoingeckoID,
		PriceUsd:    c.PriceUSD,
		PriceAt:     c.PriceAt,
	}
}
func toCryptoEntry(e *domain.CryptoEntry, c *domain.CryptoCoin) *model.CryptoEntry {
	return &model.CryptoEntry{
		ID:           strconv.FormatInt(e.ID, 10),
		Coin:         toCryptoCoin(c),
		AccountID:    strconv.FormatInt(e.AccountID, 10),
		Side:         model.CryptoSide(strings.ToUpper(e.Side)),
		Quantity:     e.Quantity,
		TotalUsd:     e.TotalUSD,
		Amount:       int32(e.Amount),
		AlreadyOwned: e.AlreadyOwned,
		Date:         e.EntryDate,
		Note:         e.Note,
	}
}
func toCryptoHoldings(hs []service.CryptoHolding) []*model.CryptoHolding {
	out := make([]*model.CryptoHolding, len(hs))
	for i, h := range hs {
		m := &model.CryptoHolding{Quantity: h.Quantity, Invested: h.Invested, Realized: h.Realized, Value: h.Value}
		if h.Coin != nil {
			m.Coin = toCryptoCoin(h.Coin)
		} else {
			id := strconv.FormatInt(h.AccountID, 10)
			m.AccountID = &id
		}
		out[i] = m
	}
	return out
}
