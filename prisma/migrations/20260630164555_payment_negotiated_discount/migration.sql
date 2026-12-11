-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Payment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "menuId" TEXT NOT NULL,
    "mainMethod" TEXT NOT NULL DEFAULT 'PIX',
    "advanceMethod" TEXT NOT NULL DEFAULT 'PIX',
    "fullPrepaid" BOOLEAN NOT NULL DEFAULT false,
    "isFirstPurchase" BOOLEAN NOT NULL DEFAULT true,
    "installments" INTEGER NOT NULL DEFAULT 1,
    "subtotal" REAL NOT NULL DEFAULT 0,
    "discountValue" REAL NOT NULL DEFAULT 0,
    "negotiatedPct" REAL NOT NULL DEFAULT 0,
    "requestedPct" REAL NOT NULL DEFAULT 0,
    "total" REAL NOT NULL DEFAULT 0,
    "signalPct" REAL NOT NULL DEFAULT 0,
    "payNow" REAL NOT NULL DEFAULT 0,
    "payOnDelivery" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDENTE',
    "chargeKind" TEXT,
    "chargeAmount" REAL NOT NULL DEFAULT 0,
    "providerOrderId" TEXT,
    "providerChargeId" TEXT,
    "pixQrCode" TEXT,
    "pixQrCodeUrl" TEXT,
    "pixExpiresAt" DATETIME,
    "checkoutUrl" TEXT,
    "paidAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Payment_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "Menu" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Payment" ("advanceMethod", "chargeAmount", "chargeKind", "checkoutUrl", "createdAt", "discountValue", "fullPrepaid", "id", "installments", "isFirstPurchase", "mainMethod", "menuId", "paidAt", "payNow", "payOnDelivery", "pixExpiresAt", "pixQrCode", "pixQrCodeUrl", "providerChargeId", "providerOrderId", "signalPct", "status", "subtotal", "total", "updatedAt") SELECT "advanceMethod", "chargeAmount", "chargeKind", "checkoutUrl", "createdAt", "discountValue", "fullPrepaid", "id", "installments", "isFirstPurchase", "mainMethod", "menuId", "paidAt", "payNow", "payOnDelivery", "pixExpiresAt", "pixQrCode", "pixQrCodeUrl", "providerChargeId", "providerOrderId", "signalPct", "status", "subtotal", "total", "updatedAt" FROM "Payment";
DROP TABLE "Payment";
ALTER TABLE "new_Payment" RENAME TO "Payment";
CREATE UNIQUE INDEX "Payment_menuId_key" ON "Payment"("menuId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
