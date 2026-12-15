-- CreateEnum
CREATE TYPE "ComandaStatus" AS ENUM ('OPEN', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ComandaItemKind" AS ENUM ('SERVICE', 'PRODUCT');

-- CreateEnum
CREATE TYPE "PaymentFormKind" AS ENUM ('CASH', 'PIX', 'DEBIT', 'CREDIT', 'PLAN', 'COURTESY', 'OTHER');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "commissionRate" DECIMAL(5,2);

-- CreateTable
CREATE TABLE "PaymentForm" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PaymentFormKind" NOT NULL DEFAULT 'OTHER',
    "entersCash" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Comanda" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "status" "ComandaStatus" NOT NULL DEFAULT 'OPEN',
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "paidAt" TIMESTAMP(3),
    "closedById" TEXT,
    "paymentId" TEXT,
    "returnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Comanda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComandaItem" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "comandaId" TEXT NOT NULL,
    "kind" "ComandaItemKind" NOT NULL,
    "serviceId" TEXT,
    "productId" TEXT,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "total" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComandaItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComandaPayment" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "comandaId" TEXT NOT NULL,
    "formId" TEXT,
    "formName" TEXT NOT NULL,
    "kind" "PaymentFormKind" NOT NULL,
    "entersCash" BOOLEAN NOT NULL DEFAULT true,
    "amount" DECIMAL(10,2) NOT NULL,
    "cashGiven" DECIMAL(10,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComandaPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentForm_businessId_idx" ON "PaymentForm"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentForm_businessId_name_key" ON "PaymentForm"("businessId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Comanda_appointmentId_key" ON "Comanda"("appointmentId");

-- CreateIndex
CREATE INDEX "Comanda_businessId_status_idx" ON "Comanda"("businessId", "status");

-- CreateIndex
CREATE INDEX "Comanda_businessId_createdAt_idx" ON "Comanda"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "ComandaItem_businessId_idx" ON "ComandaItem"("businessId");

-- CreateIndex
CREATE INDEX "ComandaItem_comandaId_idx" ON "ComandaItem"("comandaId");

-- CreateIndex
CREATE INDEX "ComandaPayment_businessId_idx" ON "ComandaPayment"("businessId");

-- CreateIndex
CREATE INDEX "ComandaPayment_comandaId_idx" ON "ComandaPayment"("comandaId");

-- AddForeignKey
ALTER TABLE "PaymentForm" ADD CONSTRAINT "PaymentForm_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comanda" ADD CONSTRAINT "Comanda_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Comanda" ADD CONSTRAINT "Comanda_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComandaItem" ADD CONSTRAINT "ComandaItem_comandaId_fkey" FOREIGN KEY ("comandaId") REFERENCES "Comanda"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComandaPayment" ADD CONSTRAINT "ComandaPayment_comandaId_fkey" FOREIGN KEY ("comandaId") REFERENCES "Comanda"("id") ON DELETE CASCADE ON UPDATE CASCADE;

