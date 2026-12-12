-- CreateEnum
CREATE TYPE "EmailKind" AS ENUM ('NUDGE', 'WEEKLY_REMINDER');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "remindersEnabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "email_send" (
    "id" TEXT NOT NULL,
    "kind" "EmailKind" NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT,
    "senderId" TEXT,
    "sentAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_send_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_send_dedupeKey_key" ON "email_send"("dedupeKey");

-- CreateIndex
CREATE INDEX "email_send_userId_idx" ON "email_send"("userId");

-- CreateIndex
CREATE INDEX "email_send_groupId_idx" ON "email_send"("groupId");

-- CreateIndex
CREATE INDEX "email_send_senderId_idx" ON "email_send"("senderId");

-- AddForeignKey
ALTER TABLE "email_send" ADD CONSTRAINT "email_send_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_send" ADD CONSTRAINT "email_send_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_send" ADD CONSTRAINT "email_send_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
