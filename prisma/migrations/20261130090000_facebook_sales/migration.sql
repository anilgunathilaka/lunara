-- Facebook sales in the office sales system (founder decision 2026-11-30).
-- Additive only: every existing sale becomes channel 'office' by default and
-- every existing row keeps its data. The live code ignores the new columns
-- until the code that uses them is deployed.

-- Where the sale was made.
CREATE TYPE "SaleChannel" AS ENUM ('office', 'facebook');

-- Facebook orders are posted to the customer.
ALTER TABLE "office_sale"
  ADD COLUMN "channel" "SaleChannel" NOT NULL DEFAULT 'office',
  ADD COLUMN "deliveryAddress" TEXT,
  ADD COLUMN "courier" TEXT,
  ADD COLUMN "trackingNumber" TEXT,
  ADD COLUMN "deliveryCharge" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "office_sale_channel_soldOn_idx" ON "office_sale"("channel", "soldOn");

-- Who the customer is on Facebook.
ALTER TABLE "office_customer"
  ADD COLUMN "facebookName" TEXT,
  ADD COLUMN "facebookUrl" TEXT;

-- Cash collected by the courier on delivery.
ALTER TYPE "OfficePaymentMethod" ADD VALUE 'cash_on_delivery';
