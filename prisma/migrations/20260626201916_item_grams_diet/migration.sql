-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Menu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "mealType" TEXT NOT NULL DEFAULT 'ALMOCO',
    "quantity" INTEGER NOT NULL DEFAULT 14,
    "status" TEXT NOT NULL DEFAULT 'RASCUNHO',
    "productionStatus" TEXT NOT NULL DEFAULT 'NAO_INICIADO',
    "deliveryDate" DATETIME,
    "sourceText" TEXT NOT NULL DEFAULT '',
    "sourceFile" TEXT,
    "totalCost" REAL NOT NULL DEFAULT 0,
    "totalPrice" REAL NOT NULL DEFAULT 0,
    "fixedExpense" REAL NOT NULL DEFAULT 0,
    "priceFactor" REAL NOT NULL DEFAULT 0.4,
    "gramsByGroup" TEXT NOT NULL DEFAULT '{}',
    "publicToken" TEXT,
    "clientNote" TEXT NOT NULL DEFAULT '',
    "clientAction" TEXT,
    "clientActionAt" DATETIME,
    "clientActionSeen" BOOLEAN NOT NULL DEFAULT true,
    "clientPaymentMethod" TEXT NOT NULL DEFAULT '',
    "clientPaymentOption" TEXT NOT NULL DEFAULT '',
    "blingOrderId" TEXT,
    "blingOrderNumber" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Menu_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Menu_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Menu" ("blingOrderId", "blingOrderNumber", "clientAction", "clientActionAt", "clientActionSeen", "clientId", "clientNote", "clientPaymentMethod", "clientPaymentOption", "createdAt", "createdById", "deliveryDate", "fixedExpense", "id", "mealType", "priceFactor", "productionStatus", "publicToken", "quantity", "sourceFile", "sourceText", "status", "totalCost", "totalPrice", "updatedAt") SELECT "blingOrderId", "blingOrderNumber", "clientAction", "clientActionAt", "clientActionSeen", "clientId", "clientNote", "clientPaymentMethod", "clientPaymentOption", "createdAt", "createdById", "deliveryDate", "fixedExpense", "id", "mealType", "priceFactor", "productionStatus", "publicToken", "quantity", "sourceFile", "sourceText", "status", "totalCost", "totalPrice", "updatedAt" FROM "Menu";
DROP TABLE "Menu";
ALTER TABLE "new_Menu" RENAME TO "Menu";
CREATE UNIQUE INDEX "Menu_publicToken_key" ON "Menu"("publicToken");
CREATE INDEX "Menu_clientId_idx" ON "Menu"("clientId");
CREATE INDEX "Menu_createdById_idx" ON "Menu"("createdById");
CREATE TABLE "new_MenuItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "menuId" TEXT NOT NULL,
    "preparationId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "mealType" TEXT NOT NULL,
    "grams" REAL NOT NULL DEFAULT 0,
    "costPerMeal" REAL NOT NULL DEFAULT 0,
    "pricePerMeal" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "MenuItem_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "Menu" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MenuItem_preparationId_fkey" FOREIGN KEY ("preparationId") REFERENCES "Preparation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_MenuItem" ("costPerMeal", "dayOfWeek", "id", "mealType", "menuId", "preparationId", "pricePerMeal") SELECT "costPerMeal", "dayOfWeek", "id", "mealType", "menuId", "preparationId", "pricePerMeal" FROM "MenuItem";
DROP TABLE "MenuItem";
ALTER TABLE "new_MenuItem" RENAME TO "MenuItem";
CREATE INDEX "MenuItem_menuId_idx" ON "MenuItem"("menuId");
CREATE INDEX "MenuItem_preparationId_idx" ON "MenuItem"("preparationId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
