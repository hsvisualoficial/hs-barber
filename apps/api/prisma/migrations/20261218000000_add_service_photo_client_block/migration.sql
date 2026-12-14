-- Foto do serviço, dados novos e bloqueio do cliente. Só acrescenta.
ALTER TABLE "clients" ADD COLUMN "cpf" TEXT,
    ADD COLUMN "instagram" TEXT,
    ADD COLUMN "address" JSONB,
    ADD COLUMN "blocked" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "blockReason" TEXT;

CREATE TABLE "service_photos" (
    "serviceId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_photos_pkey" PRIMARY KEY ("serviceId")
);

ALTER TABLE "service_photos" ADD CONSTRAINT "service_photos_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
