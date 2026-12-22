package repository

import (
	"context"
	"errors"
	"time"

	"github.com/dimakohanskyi/financist/internal/model"
	"gorm.io/gorm"
)

// cryptoCoinRow is the GORM mapping of the crypto_coins table.
type cryptoCoinRow struct {
	ID          int64 `gorm:"primaryKey"`
	Symbol      string
	CoingeckoID string `gorm:"column:coingecko_id"`
	PriceUSD    *float64
	PriceAt     *time.Time
}

func (cryptoCoinRow) TableName() string { return "crypto_coins" }

// cryptoEntryRow is the GORM mapping of the crypto_entries table.
type cryptoEntryRow struct {
	ID        int64 `gorm:"primaryKey"`
	CoinID    int64
	AccountID int64
	Side      string
	Quantity  float64
	Amount    int64
	TotalUSD  float64 `gorm:"column:total_usd"`
	// keeps the field order of model.CryptoEntry, which converts to this
	AlreadyOwned bool
	EntryDate    time.Time
	Note         string
}

func (cryptoEntryRow) TableName() string { return "crypto_entries" }

type CryptoRepo struct{ db *gorm.DB }

func NewCryptoRepo(db *gorm.DB) *CryptoRepo { return &CryptoRepo{db} }

func notFound(err error) error {
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.ErrNotFound
	}
	return err
}

func (r *CryptoRepo) ListCoins(ctx context.Context) ([]model.CryptoCoin, error) {
	var rows []cryptoCoinRow
	err := r.db.WithContext(ctx).Order("symbol").Find(&rows).Error
	out := make([]model.CryptoCoin, len(rows))
	for i, row := range rows {
		out[i] = model.CryptoCoin(row)
	}
	return out, err
}

func (r *CryptoRepo) GetCoin(ctx context.Context, id int64) (model.CryptoCoin, error) {
	var row cryptoCoinRow
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&row).Error
	return model.CryptoCoin(row), notFound(err)
}

// UpsertCoin stores coingeckoID on the coin with this symbol, creating it if new.
func (r *CryptoRepo) UpsertCoin(ctx context.Context, symbol, coingeckoID string) (int64, error) {
	var row cryptoCoinRow
	err := r.db.WithContext(ctx).Where(cryptoCoinRow{Symbol: symbol}).FirstOrCreate(&row).Error
	if err != nil || coingeckoID == row.CoingeckoID {
		return row.ID, err
	}
	return row.ID, r.db.WithContext(ctx).Model(&row).Update("coingecko_id", coingeckoID).Error
}

func (r *CryptoRepo) SetPrice(ctx context.Context, coinID int64, price float64, at time.Time) error {
	res := r.db.WithContext(ctx).Model(&cryptoCoinRow{ID: coinID}).
		Updates(map[string]any{"price_usd": price, "price_at": at})
	if res.Error == nil && res.RowsAffected == 0 {
		return model.ErrNotFound
	}
	return res.Error
}

func (r *CryptoRepo) CreateEntry(ctx context.Context, e *model.CryptoEntry) error {
	row := cryptoEntryRow(*e)
	row.EntryDate = model.Day(e.EntryDate)
	if err := r.db.WithContext(ctx).Create(&row).Error; err != nil {
		return err
	}
	e.ID = row.ID
	return nil
}

// UpdateEntry overwrites every field of the entry with e.ID.
func (r *CryptoRepo) UpdateEntry(ctx context.Context, e model.CryptoEntry) error {
	row := cryptoEntryRow(e)
	row.EntryDate = model.Day(e.EntryDate)
	res := r.db.WithContext(ctx).Model(&row).Select("*").Updates(&row)
	if res.Error == nil && res.RowsAffected == 0 {
		return model.ErrNotFound
	}
	return res.Error
}

func (r *CryptoRepo) DeleteEntry(ctx context.Context, id int64) error {
	res := r.db.WithContext(ctx).Delete(&cryptoEntryRow{}, id)
	if res.Error == nil && res.RowsAffected == 0 {
		return model.ErrNotFound
	}
	return res.Error
}

// ListEntries returns all entries, oldest first.
func (r *CryptoRepo) ListEntries(ctx context.Context) ([]model.CryptoEntry, error) {
	var rows []cryptoEntryRow
	err := r.db.WithContext(ctx).Order("entry_date, id").Find(&rows).Error
	out := make([]model.CryptoEntry, len(rows))
	for i, row := range rows {
		out[i] = model.CryptoEntry(row)
	}
	return out, err
}
