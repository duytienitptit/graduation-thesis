-- Takes the names of real clubs and players out of the seeded football templates. Each line changes
-- a value only while it is still the seeded one, so a manager's edits are kept. A new database has no
-- rows yet: it gets the same wording from templates.data.ts.
UPDATE "DesignTemplate" SET "name" = 'Quỷ Nhỏ Vào Hang' WHERE "id" = 'printed-04-mu-vao-hang' AND "name" = 'Fan MU Vào Hang';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Minh họa giữa ngực' WHERE "id" = 'printed-04-mu-vao-hang' AND "detail" = 'Meme MU · Minh họa giữa ngực';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Varsity giữa ngực' WHERE "id" = 'printed-05-mu-hen-mua-sau' AND "detail" = 'Meme MU · Varsity giữa ngực';
UPDATE "DesignTemplate" SET "detail" = 'Meme hài · Poster giữa ngực' WHERE "id" = 'printed-07-mu-hang-5-sao' AND "detail" = 'Meme MU · Poster giữa ngực';
UPDATE "DesignTemplate" SET "promptHint" = 'A cute retro cartoon graphic of a cozy 5-star cave resort interior with five golden stars, sofa, TV, snacks, Wi-Fi icon, and a little red devil chilling in a plain red T-shirt with no logos under bold text "HANG 5 SAO".' WHERE "id" = 'printed-07-mu-hang-5-sao' AND "promptHint" = 'A cute retro cartoon graphic of a cozy 5-star cave resort interior with five golden stars, sofa, TV, snacks, Wi-Fi icon, and a little red devil chilling in a red jersey under bold text "HANG 5 SAO".';
UPDATE "DesignTemplate" SET "name" = 'Vẫn Tin' WHERE "id" = 'printed-08-mu-van-tin' AND "name" = 'Vẫn Tin Quỷ Đỏ';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Minh họa giữa ngực' WHERE "id" = 'printed-08-mu-van-tin' AND "detail" = 'Meme MU · Minh họa giữa ngực';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Bảng phấn giữa ngực' WHERE "id" = 'printed-09-mu-chien-thuat' AND "detail" = 'Meme MU · Bảng phấn giữa ngực';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Hoạt hình giữa ngực' WHERE "id" = 'printed-10-mu-dung-goi' AND "detail" = 'Meme MU · Hoạt hình giữa ngực';
UPDATE "DesignTemplate" SET "name" = 'Bật Nhảy Ăn Mừng' WHERE "id" = 'printed-11-cr7-siuuu' AND "name" = 'CR7 SIUUU!';
UPDATE "DesignTemplate" SET "detail" = 'Bóng đá · Halftone giữa ngực' WHERE "id" = 'printed-11-cr7-siuuu' AND "detail" = 'Meme Ronaldo · Halftone giữa ngực';
UPDATE "DesignTemplate" SET "defaults" = jsonb_set("defaults", '{text_content}', '"VÀO!!!"') WHERE "id" = 'printed-11-cr7-siuuu' AND "defaults"->>'text_content' = 'SIUUU!';
UPDATE "DesignTemplate" SET "promptHint" = 'A dynamic gold-and-red halftone streetwear graphic of a leaping football player silhouette punching the air in comic speed-lines above huge distressed gold typography "VÀO!!!".' WHERE "id" = 'printed-11-cr7-siuuu' AND "promptHint" = 'A dynamic gold-and-red halftone streetwear graphic of a leaping football player silhouette with arms spread wide in comic speed-lines above huge distressed gold typography "SIUUU!".';
UPDATE "DesignTemplate" SET "name" = 'Xe Đạp Chổng Ngược' WHERE "id" = 'printed-12-cr7-bicycle' AND "name" = 'Xe Đạp Chổng Ngược Legend 7';
UPDATE "DesignTemplate" SET "detail" = 'Bóng đá · Halftone giữa ngực' WHERE "id" = 'printed-12-cr7-bicycle' AND "detail" = 'Meme Ronaldo · Halftone giữa ngực';
UPDATE "DesignTemplate" SET "name" = 'Dê Ngầu Số 7' WHERE "id" = 'printed-13-cr7-goat-7' AND "name" = 'GOAT Số 7';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Huy hiệu giữa ngực' WHERE "id" = 'printed-13-cr7-goat-7' AND "detail" = 'Meme Ronaldo · Huy hiệu giữa ngực';
UPDATE "DesignTemplate" SET "name" = 'Dê Vàng Vô Địch' WHERE "id" = 'printed-14-el-mago-m10' AND "name" = 'GOAT El Mago';
UPDATE "DesignTemplate" SET "defaults" = jsonb_set("defaults", '{text_content}', '"VÔ ĐỊCH"') WHERE "id" = 'printed-14-el-mago-m10' AND "defaults"->>'text_content' = 'EL MAGO';
UPDATE "DesignTemplate" SET "promptHint" = 'A charming streetwear mascot illustration of a relaxed cartoon golden goat wearing a plain blue scarf and holding a golden star trophy above bold blue-and-gold text "VÔ ĐỊCH".' WHERE "id" = 'printed-14-el-mago-m10' AND "promptHint" = 'A charming streetwear mascot illustration of a relaxed cartoon golden goat wearing a sky-blue-and-white striped scarf holding a golden star trophy and steaming mate gourd above bold blue-and-gold text "EL MAGO".';
UPDATE "DesignTemplate" SET "name" = 'Xoay 360°' WHERE "id" = 'printed-21-antony-xoay' AND "name" = 'Compa Xoay 360°';
UPDATE "DesignTemplate" SET "detail" = 'Meme bóng đá · Hoạt hình giữa ngực' WHERE "id" = 'printed-21-antony-xoay' AND "detail" = 'Meme MU · Hoạt hình giữa ngực';

-- The pictures of these three still point at a real club or player, so they leave the gallery. One whose
-- picture a manager has replaced stays.
UPDATE "DesignTemplate" SET "active" = false WHERE "id" IN ('printed-07-mu-hang-5-sao', 'printed-11-cr7-siuuu', 'printed-14-el-mago-m10') AND "imageFileId" IS NULL;
