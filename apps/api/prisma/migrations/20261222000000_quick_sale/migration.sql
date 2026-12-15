-- Venda rápida: pagamento e comanda podem existir sem horário na agenda.
ALTER TABLE "payments" ALTER COLUMN "appointmentId" DROP NOT NULL;
ALTER TABLE "Comanda" ALTER COLUMN "appointmentId" DROP NOT NULL;
ALTER TABLE "Comanda" ADD COLUMN "customerName" TEXT;
