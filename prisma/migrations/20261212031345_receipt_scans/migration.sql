-- CreateTable
CREATE TABLE "receipt_scan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receipt_scan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "receipt_scan_userId_createdAt_idx" ON "receipt_scan"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "receipt_scan" ADD CONSTRAINT "receipt_scan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
