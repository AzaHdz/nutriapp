-- AlterTable
ALTER TABLE "Consultation" ADD COLUMN     "fatEquation" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "defaultBmrFormula" TEXT,
ADD COLUMN     "defaultFatEquation" TEXT;
