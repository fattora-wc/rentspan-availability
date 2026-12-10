-- CreateTable
CREATE TABLE "RentalProduct" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "units" INTEGER NOT NULL DEFAULT 1,
    "deposit" REAL NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "Booking" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "orderId" TEXT,
    "orderName" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DepositProduct" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "RentalProduct_shop_productId_key" ON "RentalProduct"("shop", "productId");

-- CreateIndex
CREATE INDEX "Booking_shop_productId_idx" ON "Booking"("shop", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "DepositProduct_shop_amount_key" ON "DepositProduct"("shop", "amount");
