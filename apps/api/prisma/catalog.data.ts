import { PRINTED_COLOURS } from '@shirt-design/shared';
import type { Product } from '../src/integrations/catalog/catalog.port.js';

// Sample catalog with placeholder prices (owner's choice, 2026-11-27; raised by about 50% on 2026-12-22); the admin edits them later.
const COLOURS: Product['colours'] = [
  { id: 'white', name: 'Trắng', hex: '#ffffff', price: 0 },
  { id: 'black', name: 'Đen', hex: '#000000', price: 0 },
  { id: 'grey', name: 'Xám', hex: '#9ca3af', price: 0 },
  { id: 'navy', name: 'Xanh navy', hex: '#1e2a55', price: 0 },
  { id: 'blue', name: 'Xanh dương', hex: '#1d6fd8', price: 0 },
  { id: 'green', name: 'Xanh lá', hex: '#15803d', price: 0 },
  { id: 'red', name: 'Đỏ', hex: '#dc2626', price: 0 },
  { id: 'yellow', name: 'Vàng', hex: '#facc15', price: 0 },
];

/** The blank shirts a print goes on, each with its own picture. */
const PRINTED: Product['colours'] = PRINTED_COLOURS.map((colour) => ({ ...colour, price: 0 }));

const SIZES: Product['sizes'] = ['S', 'M', 'L', 'XL', '2XL', '3XL'].map((id) => ({
  id,
  name: id,
  price: id.endsWith('XL') && id !== 'XL' ? 15_000 : 0,
}));

// From FaxTech-1: 5% off from 20 shirts, 10% from 50, 15% from 100.
const DISCOUNTS: Product['discounts'] = [
  { minQuantity: 20, percent: 5 },
  { minQuantity: 50, percent: 10 },
  { minQuantity: 100, percent: 15 },
];

const SPORT_MATERIALS: Product['materials'] = [
  { id: 'cool-knit', name: 'Thun lạnh', price: 0 },
  { id: 'mesh', name: 'Thun mè thể thao', price: 0 },
];

export const PRODUCTS: (Omit<Product, 'active'> & { active?: boolean })[] = [
  {
    id: 'printed-shirt',
    name: 'Áo in hình',
    shirtType: 'PRINTED',
    description: 'Một chiếc áo, ngàn cách kể câu chuyện của bạn.',
    basePrice: 145_000,
    colours: PRINTED,
    materials: [
      { id: 'cotton', name: 'Cotton 100%', price: 0 },
      { id: 'cvc', name: 'Cotton pha CVC', price: 0 },
      { id: 'cool-knit', name: 'Thun lạnh', price: 15_000 },
    ],
    sizes: SIZES,
    discounts: DISCOUNTS,
  },
  {
    id: 'football-shirt',
    name: 'Áo đá bóng',
    shirtType: 'FOOTBALL',
    description: 'Áo đấu cho cả đội, in tên, số và logo.',
    basePrice: 180_000,
    colours: COLOURS,
    materials: SPORT_MATERIALS,
    sizes: SIZES,
    discounts: DISCOUNTS,
  },
  {
    id: 'volleyball-shirt',
    name: 'Áo bóng chuyền',
    shirtType: 'VOLLEYBALL',
    // Not offered since 2026-12-21; kept for the designs and orders already made.
    active: false,
    description: 'Áo thi đấu bóng chuyền, in tên, số và logo.',
    basePrice: 180_000,
    colours: COLOURS,
    materials: SPORT_MATERIALS,
    sizes: SIZES,
    discounts: DISCOUNTS,
  },
];
