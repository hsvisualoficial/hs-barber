-- Logo do estabelecimento. Só acrescenta.
CREATE TABLE "business_logos" (
    "businessId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_logos_pkey" PRIMARY KEY ("businessId")
);

ALTER TABLE "business_logos" ADD CONSTRAINT "business_logos_businessId_fkey"
    FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
