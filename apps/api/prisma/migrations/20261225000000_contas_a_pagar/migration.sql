-- Contas a pagar e repetição mensal. Só acrescenta; não mexe no que existe.
ALTER TABLE "receivables" ADD COLUMN "repeatMonthly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "receivables" ADD COLUMN "nextId" TEXT;

CREATE TYPE "PayableStatus" AS ENUM ('OPEN', 'PAID');

CREATE TABLE "payables" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "payer" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "dueDate" DATE NOT NULL,
    "status" "PayableStatus" NOT NULL DEFAULT 'OPEN',
    "paidAt" TIMESTAMP(3),
    "repeatMonthly" BOOLEAN NOT NULL DEFAULT false,
    "nextId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payables_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "payables_businessId_status_dueDate_idx" ON "payables"("businessId", "status", "dueDate");

ALTER TABLE "payables" ADD CONSTRAINT "payables_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
