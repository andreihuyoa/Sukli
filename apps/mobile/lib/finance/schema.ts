export const financeSchemaSql = `
CREATE TABLE IF NOT EXISTS money_accounts (
 id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
 opening_centavos INTEGER NOT NULL CHECK(opening_centavos >= 0), created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS financial_transactions (
 id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('cash_in','cash_out','load')),
 account_id TEXT NOT NULL REFERENCES money_accounts(id),
 principal_centavos INTEGER NOT NULL CHECK(principal_centavos > 0),
 fee_centavos INTEGER NOT NULL CHECK(fee_centavos >= 0), charge_centavos INTEGER NOT NULL CHECK(charge_centavos >= 0),
 fee_mode TEXT NOT NULL CHECK(fee_mode IN ('extra','withheld')),
 cash_in_centavos INTEGER NOT NULL, cash_out_centavos INTEGER NOT NULL, wallet_delta_centavos INTEGER NOT NULL,
 reference_suffix TEXT, created_at INTEGER NOT NULL, business_date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS financial_transactions_date ON financial_transactions(business_date,created_at);
CREATE TABLE IF NOT EXISTS money_movements (
 id INTEGER PRIMARY KEY, event_id TEXT NOT NULL, account_id TEXT NOT NULL REFERENCES money_accounts(id),
 amount_centavos INTEGER NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS money_movements_account ON money_movements(account_id);
CREATE TABLE IF NOT EXISTS ledger_drafts (id TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
INSERT OR IGNORE INTO money_accounts(id,name,opening_centavos,created_at) VALUES('services-cash','Services Cash',0,0);
`;

export const financeOperationsSql = `
ALTER TABLE financial_transactions ADD COLUMN occurred_at INTEGER;
UPDATE financial_transactions SET occurred_at=created_at WHERE occurred_at IS NULL;
CREATE TABLE ledger_operations (
 id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL,
 payload TEXT NOT NULL, note TEXT NOT NULL, original_id TEXT UNIQUE REFERENCES financial_transactions(id),
 created_at INTEGER NOT NULL, business_date TEXT NOT NULL
);
CREATE TABLE balance_checks (
 id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES money_accounts(id),
 expected_centavos INTEGER NOT NULL, observed_centavos INTEGER NOT NULL,
 difference_centavos INTEGER NOT NULL, adjusted INTEGER NOT NULL CHECK(adjusted IN(0,1)),
 note TEXT NOT NULL, created_at INTEGER NOT NULL, business_date TEXT NOT NULL,
 close_id TEXT REFERENCES day_closes(id)
);
CREATE TABLE day_closes (
 id TEXT PRIMARY KEY NOT NULL, business_date TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL, note TEXT NOT NULL
);
CREATE INDEX ledger_operations_date ON ledger_operations(business_date,created_at);
CREATE INDEX balance_checks_date ON balance_checks(business_date,created_at);
CREATE TRIGGER financial_transactions_no_update BEFORE UPDATE ON financial_transactions BEGIN SELECT RAISE(ABORT,'Completed records are immutable'); END;
CREATE TRIGGER financial_transactions_no_delete BEFORE DELETE ON financial_transactions BEGIN SELECT RAISE(ABORT,'Completed records are immutable'); END;
CREATE TRIGGER money_movements_no_update BEFORE UPDATE ON money_movements BEGIN SELECT RAISE(ABORT,'Movements are immutable'); END;
CREATE TRIGGER money_movements_no_delete BEFORE DELETE ON money_movements BEGIN SELECT RAISE(ABORT,'Movements are immutable'); END;
`;
