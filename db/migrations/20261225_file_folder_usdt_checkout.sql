-- Owner-only additive change to the existing effective File Folder ledger.
-- Rehearse against the original runtime schema and grant only SELECT/INSERT
-- for the new fields; keep existing TRX checkout and historical orders intact.
ALTER TABLE file_folder_purchases
  ADD COLUMN IF NOT EXISTS amount_usdt numeric(30,8),
  ADD COLUMN IF NOT EXISTS payment_quote jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS idx_file_folder_usdt_quote_one_purchase ON file_folder_purchases ((payment_quote->>'id'))
  WHERE payment_method='usdt' AND payment_quote IS NOT NULL;
-- Enable WEAVE_FILE_FOLDER_USDT_ENABLED only after exact review and deployment.
