-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Menu" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "mealType" TEXT NOT NULL DEFAULT 'ALMOCO',
    "mealLabels" TEXT NOT NULL DEFAULT '{}',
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
    "editUnlocked" BOOLEAN NOT NULL DEFAULT false,
    "blingOrderId" TEXT,
    "blingOrderNumber" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Menu_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Menu_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Menu" ("activeGroups", "approvedAt", "approvedByName", "blingOrderId", "blingOrderNumber", "changeRequests", "clientAction", "clientActionAt", "clientActionSeen", "clientId", "clientNote", "clientPaymentMethod", "clientPaymentOption", "createdAt", "createdById", "deliveryDate", "discountRequestedPct", "editUnlocked", "excludedDays", "fixedExpense", "gramsByGroup", "gramsByPrep", "id", "mealLabels", "mealType", "negotiatedPct", "priceFactor", "producedAt", "productionStatus", "publicToken", "quantity", "slotQuantities", "sourceFile", "sourceParsed", "sourceText", "sourceWarnings", "status", "totalCost", "totalPrice", "updatedAt", "viewedAt") SELECT "activeGroups", "approvedAt", "approvedByName", "blingOrderId", "blingOrderNumber", "changeRequests", "clientAction", "clientActionAt", "clientActionSeen", "clientId", "clientNote", "clientPaymentMethod", "clientPaymentOption", "createdAt", "createdById", "deliveryDate", "discountRequestedPct", "editUnlocked", "excludedDays", "fixedExpense", "gramsByGroup", "gramsByPrep", "id", "mealLabels", "mealType", "negotiatedPct", "priceFactor", "producedAt", "productionStatus", "publicToken", "quantity", "slotQuantities", "sourceFile", "sourceParsed", "sourceText", "sourceWarnings", "status", "totalCost", "totalPrice", "updatedAt", "viewedAt" FROM "Menu";
DROP TABLE "Menu";
ALTER TABLE "new_Menu" RENAME TO "Menu";
CREATE UNIQUE INDEX "Menu_publicToken_key" ON "Menu"("publicToken");
CREATE INDEX "Menu_clientId_idx" ON "Menu"("clientId");
CREATE INDEX "Menu_createdById_idx" ON "Menu"("createdById");
CREATE TABLE "new_ProductionOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientName" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'Manual',
    "note" TEXT NOT NULL DEFAULT '',
    "mealType" TEXT,
    "quantity" INTEGER,
    "deliveryDate" DATETIME,
    "productionStatus" TEXT NOT NULL DEFAULT 'NAO_INICIADO',
    "awaitingNote" TEXT NOT NULL DEFAULT '',
    "producedAt" DATETIME,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProductionOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ProductionOrder" ("clientName", "createdAt", "createdById", "deliveryDate", "id", "mealType", "note", "producedAt", "productionStatus", "quantity", "source", "updatedAt") SELECT "clientName", "createdAt", "createdById", "deliveryDate", "id", "mealType", "note", "producedAt", "productionStatus", "quantity", "source", "updatedAt" FROM "ProductionOrder";
DROP TABLE "ProductionOrder";
ALTER TABLE "new_ProductionOrder" RENAME TO "ProductionOrder";
CREATE INDEX "ProductionOrder_createdById_idx" ON "ProductionOrder"("createdById");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
