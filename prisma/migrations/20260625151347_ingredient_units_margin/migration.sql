/*
  Warnings:

  - You are about to drop the column `cookingFactor` on the `Ingredient` table. All the data in the column will be lost.
  - You are about to drop the column `pricePerKg` on the `Ingredient` table. All the data in the column will be lost.
  - You are about to drop the column `profitMargin` on the `Ingredient` table. All the data in the column will be lost.

*/
-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Ingredient" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'KG',
    "grossMeasure" REAL NOT NULL DEFAULT 0,
    "netMeasure" REAL NOT NULL DEFAULT 1,
    "price" REAL NOT NULL DEFAULT 0,
    "containsGluten" BOOLEAN NOT NULL DEFAULT false,
    "containsLactose" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Ingredient" ("active", "containsGluten", "containsLactose", "createdAt", "group", "id", "name", "updatedAt") SELECT "active", "containsGluten", "containsLactose", "createdAt", "group", "id", "name", "updatedAt" FROM "Ingredient";
DROP TABLE "Ingredient";
ALTER TABLE "new_Ingredient" RENAME TO "Ingredient";
CREATE UNIQUE INDEX "Ingredient_name_group_key" ON "Ingredient"("name", "group");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
