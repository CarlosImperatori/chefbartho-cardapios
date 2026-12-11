-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "menuId" TEXT NOT NULL,
    "mainMethod" TEXT NOT NULL DEFAULT 'PIX',
    "advanceMethod" TEXT NOT NULL DEFAULT 'PIX',
    "fullPrepaid" BOOLEAN NOT NULL DEFAULT false,
    "isFirstPurchase" BOOLEAN NOT NULL DEFAULT true,
    "installments" INTEGER NOT NULL DEFAULT 1,
    "subtotal" REAL NOT NULL DEFAULT 0,
    "discountValue" REAL NOT NULL DEFAULT 0,
    "total" REAL NOT NULL DEFAULT 0,
    "signalPct" REAL NOT NULL DEFAULT 0,
    "payNow" REAL NOT NULL DEFAULT 0,
    "payOnDelivery" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDENTE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Payment_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "Menu" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_menuId_key" ON "Payment"("menuId");
