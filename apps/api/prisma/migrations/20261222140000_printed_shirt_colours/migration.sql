-- The printed shirt comes in the 6 colours that have a picture of the blank shirt (owner, 2026-12-22).
-- Designs and orders keep a copy of their colour, so the ones already made do not change.
UPDATE "Product"
SET "colours" = '[
  {"id": "black", "name": "Đen", "hex": "#121212", "price": 0},
  {"id": "white", "name": "Trắng", "hex": "#f8f8f6", "price": 0},
  {"id": "beige", "name": "Be", "hex": "#cec0a7", "price": 0},
  {"id": "navy", "name": "Xanh navy", "hex": "#1d2d50", "price": 0},
  {"id": "washed-grey", "name": "Xám wash", "hex": "#757677", "price": 0},
  {"id": "washed-black", "name": "Đen wash", "hex": "#363637", "price": 0}
]'::jsonb
WHERE "id" = 'printed-shirt';
