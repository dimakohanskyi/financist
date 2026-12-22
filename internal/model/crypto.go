package model

import "time"

const (
	CryptoBuy  = "buy"
	CryptoSell = "sell"
)

// CryptoCoin is a tracked coin. CoingeckoID empty means its price is only set by hand.
type CryptoCoin struct {
	ID          int64
	Symbol      string
	CoingeckoID string
	PriceUSD    *float64
	PriceAt     *time.Time
}

// CryptoEntry is a buy or sell. Amount is what was paid (buy) or received (sell), fees
// included, in minor units of the account's currency; TotalUSD is its value at EntryDate.
type CryptoEntry struct {
	ID        int64
	CoinID    int64
	AccountID int64
	Side      string
	Quantity  float64
	Amount    int64
	TotalUSD  float64
	// AlreadyOwned records the cost without moving the account's balance.
	AlreadyOwned bool
	EntryDate    time.Time
	Note         string
}

// CryptoPosition is a holding at average cost. Value is nil when the coin has no price.
type CryptoPosition struct {
	Quantity float64
	Invested float64 // cost of what is still held
	Realized float64 // profit locked in by sells
	Value    *float64
}
