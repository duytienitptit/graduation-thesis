-- AlterTable
ALTER TABLE "DesignTemplate" ADD COLUMN     "backImageFileId" TEXT,
ADD COLUMN     "colour" TEXT,
ADD COLUMN     "cut" TEXT,
ADD COLUMN     "sleeve" TEXT,
ADD COLUMN     "zones" JSONB;

-- AddForeignKey
ALTER TABLE "DesignTemplate" ADD CONSTRAINT "DesignTemplate_backImageFileId_fkey" FOREIGN KEY ("backImageFileId") REFERENCES "FileObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Filter tags for the kits already seeded. The columns are new, so no manager's edit is touched.
-- Kits a manager added get the usual cut and sleeve; their colour is set on the template page.
UPDATE "DesignTemplate" SET "cut" = 'men', "sleeve" = 'short' WHERE "shirtType" IN ('FOOTBALL', 'VOLLEYBALL');
UPDATE "DesignTemplate" SET "colour" = 'beige' WHERE "id" IN ('football-18-beige-black', 'football-20-beige-maroon', 'football-30-beige-burgundy', 'football-33-beige-navy', 'football-37-beige-blue', 'football-41-beige-black', 'football-48-beige-orange-black', 'volleyball-03-cream-orange', 'volleyball-17-cream-navy-red', 'volleyball-22-cream-black');
UPDATE "DesignTemplate" SET "colour" = 'blue' WHERE "id" IN ('football-06-blue-black', 'football-09-sky-royal-blue', 'football-13-sky-red', 'football-15-royal-blue-white', 'football-16-sky-black', 'football-21-royal-blue-yellow', 'football-31-blue-black', 'football-34-blue-pink', 'football-36-blue-pink', 'football-38-blue-yellow', 'football-44-royal-orange', 'volleyball-05-sky-geo', 'volleyball-10-royal-red-white', 'volleyball-14-sky-navy-yellow', 'volleyball-16-sky-blue', 'volleyball-21-blue-cream', 'volleyball-26-sky-navy', 'volleyball-33-sky-yellow-navy', 'volleyball-35-royal-yellow-white', 'volleyball-42-sky-teal-black', 'volleyball-46-blue-teal', 'volleyball-49-sky-lime');
UPDATE "DesignTemplate" SET "colour" = 'green' WHERE "id" IN ('football-22-lime-dark-green', 'football-25-lime-forest', 'football-27-lime-navy', 'football-32-green-black', 'football-39-green-mint', 'volleyball-48-green-cream');
UPDATE "DesignTemplate" SET "colour" = 'grey' WHERE "id" IN ('football-23-gray-orange');
UPDATE "DesignTemplate" SET "colour" = 'navy' WHERE "id" IN ('football-19-navy-white', 'volleyball-12-navy-red', 'volleyball-23-navy-peach', 'volleyball-28-navy-pink', 'volleyball-31-navy-black-white', 'volleyball-34-navy-red-white', 'volleyball-36-navy-white-slate', 'volleyball-43-navy-red-black', 'volleyball-44-navy-blue-white');
UPDATE "DesignTemplate" SET "colour" = 'orange' WHERE "id" IN ('football-02-orange-black', 'football-08-orange-blue', 'football-42-orange-black', 'football-46-tan-black');
UPDATE "DesignTemplate" SET "colour" = 'pink' WHERE "id" IN ('football-12-pink-navy', 'football-24-peach-black', 'football-29-pink-navy', 'football-40-pink-navy', 'football-49-pink-dark-green', 'volleyball-18-pink-navy', 'volleyball-47-pink-blue');
UPDATE "DesignTemplate" SET "colour" = 'purple' WHERE "id" IN ('football-07-purple-lavender', 'football-17-purple-navy', 'volleyball-40-purple-black-gold');
UPDATE "DesignTemplate" SET "colour" = 'red' WHERE "id" IN ('football-04-red-navy', 'football-45-red-black', 'football-50-red-blue-navy', 'volleyball-02-crimson-black', 'volleyball-24-red-navy', 'volleyball-30-red-yellow-black', 'volleyball-38-red-maroon-black');
UPDATE "DesignTemplate" SET "colour" = 'teal' WHERE "id" IN ('football-03-teal-yellow', 'football-10-teal-orange', 'volleyball-01-teal-cream', 'volleyball-08-mint-black', 'volleyball-13-mint-navy', 'volleyball-15-aqua-white-cyan', 'volleyball-19-teal-yellow', 'volleyball-20-teal-white', 'volleyball-45-teal-pink-black');
UPDATE "DesignTemplate" SET "colour" = 'white' WHERE "id" IN ('football-05-white-red', 'football-11-white-navy', 'football-26-white-maroon', 'football-28-white-forest', 'football-35-white-pink', 'football-47-white-red-black', 'volleyball-04-white-cyan', 'volleyball-09-white-red-blue', 'volleyball-11-white-pink-blue', 'volleyball-25-white-red', 'volleyball-27-white-blue', 'volleyball-29-white-cyan-navy', 'volleyball-32-white-orange-teal', 'volleyball-37-white-black-gold', 'volleyball-39-white-blue-red', 'volleyball-41-white-grey');
UPDATE "DesignTemplate" SET "colour" = 'yellow' WHERE "id" IN ('football-01-yellow-blue', 'football-14-yellow-green', 'football-43-yellow-navy', 'volleyball-06-yellow-blue', 'volleyball-07-charcoal-yellow');
UPDATE "DesignTemplate" SET "cut" = 'women' WHERE "id" IN ('volleyball-02-crimson-black', 'volleyball-04-white-cyan', 'volleyball-06-yellow-blue', 'volleyball-08-mint-black', 'volleyball-10-royal-red-white', 'volleyball-12-navy-red', 'volleyball-14-sky-navy-yellow', 'volleyball-16-sky-blue', 'volleyball-18-pink-navy', 'volleyball-20-teal-white', 'volleyball-22-cream-black', 'volleyball-24-red-navy', 'volleyball-28-navy-pink', 'volleyball-30-red-yellow-black', 'volleyball-32-white-orange-teal', 'volleyball-34-navy-red-white', 'volleyball-36-navy-white-slate', 'volleyball-38-red-maroon-black', 'volleyball-40-purple-black-gold', 'volleyball-42-sky-teal-black', 'volleyball-44-navy-blue-white', 'volleyball-46-blue-teal', 'volleyball-48-green-cream');
UPDATE "DesignTemplate" SET "sleeve" = 'sleeveless' WHERE "id" IN ('volleyball-26-sky-navy', 'volleyball-27-white-blue');
