/*
  Warnings:

  - You are about to drop the column `articleType` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `customCss` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `customJs` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `isSponsored` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `priority` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `schemaMarkup` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `socialMediaPreview` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `sponsorInfo` on the `BlogPost` table. All the data in the column will be lost.
  - You are about to drop the column `twitterCardType` on the `BlogPost` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "BlogPost" DROP COLUMN "articleType",
DROP COLUMN "customCss",
DROP COLUMN "customJs",
DROP COLUMN "isSponsored",
DROP COLUMN "priority",
DROP COLUMN "schemaMarkup",
DROP COLUMN "socialMediaPreview",
DROP COLUMN "sponsorInfo",
DROP COLUMN "twitterCardType";
