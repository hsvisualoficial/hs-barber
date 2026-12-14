-- Categoria e prazo de retorno do serviço; foto do colaborador. Só acrescenta.
ALTER TABLE "services" ADD COLUMN "category" TEXT;
ALTER TABLE "services" ADD COLUMN "returnDays" INTEGER;

CREATE TABLE "user_photos" (
    "userId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_photos_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "user_photos" ADD CONSTRAINT "user_photos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
