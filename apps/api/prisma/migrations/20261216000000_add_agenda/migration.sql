-- Só acrescenta colunas e uma tabela nova; nada é apagado.
ALTER TABLE "appointments" ADD COLUMN "extraServiceIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "appointments" ADD COLUMN "price" DECIMAL(10,2);
ALTER TABLE "appointments" ADD COLUMN "walkInName" TEXT;

CREATE TABLE "time_blocks" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "professionalId" TEXT,
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "weekly" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_blocks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "time_blocks_businessId_date_idx" ON "time_blocks"("businessId", "date");

ALTER TABLE "time_blocks" ADD CONSTRAINT "time_blocks_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "time_blocks" ADD CONSTRAINT "time_blocks_professionalId_fkey" FOREIGN KEY ("professionalId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
