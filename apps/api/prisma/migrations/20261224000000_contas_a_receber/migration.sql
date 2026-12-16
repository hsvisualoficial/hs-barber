-- Contas a receber: só acrescenta uma tabela nova, não mexe no que existe.
CREATE TYPE "ReceivableStatus" AS ENUM ('OPEN', 'RECEIVED');

CREATE TABLE "receivables" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "payer" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "dueDate" DATE NOT NULL,
    "status" "ReceivableStatus" NOT NULL DEFAULT 'OPEN',
    "receivedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "receivables_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "receivables_businessId_status_dueDate_idx" ON "receivables"("businessId", "status", "dueDate");

ALTER TABLE "receivables" ADD CONSTRAINT "receivables_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
