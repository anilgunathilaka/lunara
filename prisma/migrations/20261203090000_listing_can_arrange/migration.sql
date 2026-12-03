-- "Can arrange when sold out" on a saree (founder decision 2026-12-03).
-- Additive only: one new column, off for every existing saree. No existing
-- row changes. The live code ignores the column until the code that uses it
-- is deployed.
ALTER TABLE "curated_listing" ADD COLUMN "canArrange" BOOLEAN NOT NULL DEFAULT false;
