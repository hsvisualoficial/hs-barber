-- Fila das mensagens automáticas do WhatsApp. Só acrescenta.
ALTER TABLE "message_templates" ADD COLUMN "offsetMinutes" INTEGER,
    ADD COLUMN "activeSince" TIMESTAMP(3);

CREATE TABLE "message_outbox" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "kind" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "text" TEXT,
    "error" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "message_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "message_outbox_businessId_dedupeKey_key" ON "message_outbox"("businessId", "dedupeKey");
CREATE INDEX "message_outbox_businessId_status_scheduledFor_idx" ON "message_outbox"("businessId", "status", "scheduledFor");

ALTER TABLE "message_outbox" ADD CONSTRAINT "message_outbox_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "message_outbox" ADD CONSTRAINT "message_outbox_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
