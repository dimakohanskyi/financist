-- +goose up

-- 16, not 15: an unreleased version 15 left crypto tables of another shape in some
-- databases, so they are replaced. Its cached prices are refetchable.
DROP TABLE IF EXISTS crypto_trades;
DROP TABLE IF EXISTS crypto_prices;
DROP TABLE IF EXISTS crypto_entries;
DROP TABLE IF EXISTS crypto_coins;

-- A coin's price is set by hand or fetched from CoinGecko; no history is kept.
CREATE TABLE crypto_coins(
    id INTEGER PRIMARY KEY,
    symbol TEXT NOT NULL UNIQUE CHECK(symbol <> ''),
    coingecko_id TEXT NOT NULL DEFAULT '', -- empty: price is manual only
    price_usd REAL,
    price_at DATETIME
);

-- ponytail: REAL quantity and USD, not exact decimals. Money that moves accounts is in amount.
CREATE TABLE crypto_entries(
    id INTEGER PRIMARY KEY,
    coin_id INTEGER NOT NULL REFERENCES crypto_coins(id),
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    side TEXT NOT NULL CHECK(side IN ('buy', 'sell')),
    quantity REAL NOT NULL CHECK(quantity > 0),
    amount INTEGER NOT NULL CHECK(amount >= 0), -- minor units of the account's currency, fees included
    total_usd REAL NOT NULL CHECK(total_usd >= 0), -- amount converted at entry_date
    already_owned BOOLEAN NOT NULL DEFAULT 0, -- 1: leaves the account balance alone
    entry_date DATETIME NOT NULL,
    note TEXT NOT NULL DEFAULT ''
);

-- +goose down
DROP TABLE IF EXISTS crypto_entries;
DROP TABLE IF EXISTS crypto_coins;
