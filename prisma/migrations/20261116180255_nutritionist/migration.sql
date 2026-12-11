-- CreateTable
CREATE TABLE "Nutritionist" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "crn" TEXT NOT NULL DEFAULT '',
    "phone" TEXT,
    "email" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Menu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "mealType" TEXT NOT NULL DEFAULT 'ALMOCO',
    "mealLabels" TEXT NOT NULL DEFAULT '{}',
    "clientNameOverride" TEXT NOT NULL DEFAULT '',
    "internalNote" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL DEFAULT 14,
    "status" TEXT NOT NULL DEFAULT 'RASCUNHO',
    "productionStatus" TEXT NOT NULL DEFAULT 'NAO_INICIADO',
    "awaitingNote" TEXT NOT NULL DEFAULT '',
    "producedAt" DATETIME,
    "deliveryDate" DATETIME,
    "sourceText" TEXT NOT NULL DEFAULT '',
    "sourceFile" TEXT,
    "totalCost" REAL NOT NULL DEFAULT 0,
    "totalPrice" REAL NOT NULL DEFAULT 0,
    "fixedExpense" REAL NOT NULL DEFAULT 0,
    "priceFactor" REAL NOT NULL DEFAULT 0.4,
    "increasePct" REAL NOT NULL DEFAULT 0,
    "gramsByGroup" TEXT NOT NULL DEFAULT '{}',
    "gramsByPrep" TEXT NOT NULL DEFAULT '{}',
    "activeGroups" TEXT NOT NULL DEFAULT '',
    "excludedDays" TEXT NOT NULL DEFAULT '[]',
    "slotQuantities" TEXT NOT NULL DEFAULT '{}',
    "negotiatedPct" REAL NOT NULL DEFAULT 0,
    "discountRequestedPct" REAL NOT NULL DEFAULT 0,
    "sourceParsed" TEXT NOT NULL DEFAULT '',
    "sourceWarnings" TEXT NOT NULL DEFAULT '',
    "publicToken" TEXT,
    "clientNote" TEXT NOT NULL DEFAULT '',
    "clientAction" TEXT,
    "clientActionAt" DATETIME,
    "clientActionSeen" BOOLEAN NOT NULL DEFAULT true,
    "changeRequests" INTEGER NOT NULL DEFAULT 0,
    "viewedAt" DATETIME,
    "approvedByName" TEXT NOT NULL DEFAULT '',
    "approvedAt" DATETIME,
    "clientPaymentMethod" TEXT NOT NULL DEFAULT '',
    "clientPaymentOption" TEXT NOT NULL DEFAULT '',
    "paymentReceipt" TEXT NOT NULL DEFAULT '',
    "editUnlocked" BOOLEAN NOT NULL DEFAULT false,
    "blingOrderId" TEXT,
    "blingOrderNumber" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "nutritionistId" TEXT,
    CONSTRAINT "Menu_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Menu_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Menu_nutritionistId_fkey" FOREIGN KEY ("nutritionistId") REFERENCES "Nutritionist" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Menu" ("activeGroups", "approvedAt", "approvedByName", "awaitingNote", "blingOrderId", "blingOrderNumber", "changeRequests", "clientAction", "clientActionAt", "clientActionSeen", "clientId", "clientNameOverride", "clientNote", "clientPaymentMethod", "clientPaymentOption", "createdAt", "createdById", "deliveryDate", "discountRequestedPct", "editUnlocked", "excludedDays", "fixedExpense", "gramsByGroup", "gramsByPrep", "id", "increasePct", "internalNote", "mealLabels", "mealType", "negotiatedPct", "paymentReceipt", "priceFactor", "producedAt", "productionStatus", "publicToken", "quantity", "slotQuantities", "sourceFile", "sourceParsed", "sourceText", "sourceWarnings", "status", "totalCost", "totalPrice", "updatedAt", "viewedAt") SELECT "activeGroups", "approvedAt", "approvedByName", "awaitingNote", "blingOrderId", "blingOrderNumber", "changeRequests", "clientAction", "clientActionAt", "clientActionSeen", "clientId", "clientNameOverride", "clientNote", "clientPaymentMethod", "clientPaymentOption", "createdAt", "createdById", "deliveryDate", "discountRequestedPct", "editUnlocked", "excludedDays", "fixedExpense", "gramsByGroup", "gramsByPrep", "id", "increasePct", "internalNote", "mealLabels", "mealType", "negotiatedPct", "paymentReceipt", "priceFactor", "producedAt", "productionStatus", "publicToken", "quantity", "slotQuantities", "sourceFile", "sourceParsed", "sourceText", "sourceWarnings", "status", "totalCost", "totalPrice", "updatedAt", "viewedAt" FROM "Menu";
DROP TABLE "Menu";
ALTER TABLE "new_Menu" RENAME TO "Menu";
CREATE UNIQUE INDEX "Menu_publicToken_key" ON "Menu"("publicToken");
CREATE INDEX "Menu_clientId_idx" ON "Menu"("clientId");
CREATE INDEX "Menu_createdById_idx" ON "Menu"("createdById");
CREATE INDEX "Menu_nutritionistId_idx" ON "Menu"("nutritionistId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
