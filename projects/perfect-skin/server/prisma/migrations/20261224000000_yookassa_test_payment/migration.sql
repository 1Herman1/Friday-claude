-- Source only. Must be reviewed and applied later against an authorized disposable DB first.
CREATE TABLE "payment_checkout_contexts" (
  "orderId" TEXT NOT NULL PRIMARY KEY REFERENCES "orders"("id") ON DELETE RESTRICT,
  "guestHash" TEXT NOT NULL
);
CREATE TABLE "payment_attempts" (
  "orderId" TEXT NOT NULL PRIMARY KEY REFERENCES "orders"("id") ON DELETE RESTRICT,
  "key" TEXT NOT NULL UNIQUE,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "shopId" TEXT NOT NULL,
  "returnUrl" TEXT NOT NULL,
  "providerId" TEXT UNIQUE,
  "status" TEXT NOT NULL DEFAULT 'unknown'
);
