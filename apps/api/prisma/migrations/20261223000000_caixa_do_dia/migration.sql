-- Caixa do dia: troco inicial, conferência do dinheiro e sangria/suprimento. Só acrescenta, não mexe no que existe.
ALTER TABLE "cash_registers" ADD COLUMN "openingAmount" DECIMAL(10,2);
ALTER TABLE "cash_registers" ADD COLUMN "openedAt" TIMESTAMP(3);
ALTER TABLE "cash_registers" ADD COLUMN "openedById" TEXT;
ALTER TABLE "cash_registers" ADD COLUMN "countedCash" DECIMAL(10,2);
ALTER TABLE "cash_registers" ADD COLUMN "cashDifference" DECIMAL(10,2);

CREATE TYPE "CashMovementType" AS ENUM ('SANGRIA', 'SUPRIMENTO');

CREATE TABLE "cash_movements" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "CashMovementType" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cash_movements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cash_movements_businessId_date_idx" ON "cash_movements"("businessId", "date");

ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
