ALTER TABLE dynasty.bank_loans
 ADD COLUMN installments smallint NOT NULL DEFAULT 1 CHECK(installments IN (1,3)),
 ADD COLUMN next_collection timestamptz,
 ADD COLUMN late boolean NOT NULL DEFAULT false;
UPDATE dynasty.bank_loans SET next_collection=due_at WHERE paid_at IS NULL;
CREATE INDEX bank_collection_due ON dynasty.bank_loans(next_collection) WHERE paid_at IS NULL;
CREATE INDEX cash_timeline ON dynasty.financial_ledger(company_id,created_at);
CREATE INDEX stock_trade_day ON dynasty.stock_trades(company_id,created_at);
