import {
  KIT_TURNS,
  type KitColour,
  type KitCut,
  type KitGroup,
  type KitSleeve,
} from '@shirt-design/shared';

/** The words the gallery and the managers' template page use for a template's tags. */
export const OCCASIONS: [string, string][] = [
  ['class', 'Lớp học'],
  ['team', 'Đội nhóm'],
  ['company', 'Công ty'],
  ['event', 'Sự kiện'],
  ['friends', 'Bạn bè'],
  ['family', 'Gia đình'],
];
export const OCCASION_LABEL: Record<string, string> = Object.fromEntries(OCCASIONS);

// The same words as the customer's style question.
export const STYLES: [string, string][] = [
  ['minimal', 'Tối giản'],
  ['energetic', 'Năng động'],
  ['bold', 'Cá tính'],
  ['cute', 'Dễ thương'],
  ['classic', 'Cổ điển'],
];
export const STYLE_LABEL: Record<string, string> = Object.fromEntries(STYLES);

/** Folds Vietnamese marks away, so "ca phe" finds "Cà phê". */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** True when every word of the search is somewhere in the text, marks and case ignored. */
export const matchesWords = (text: string, search: string) => {
  const haystack = fold(text);
  return fold(search)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
};

/** Team kits: the main colour's name, and a dot for its filter button. */
export const KIT_COLOUR_TAGS: [KitColour, string, string][] = [
  ['white', 'Trắng', '#ffffff'],
  ['black', 'Đen', '#111111'],
  ['grey', 'Xám', '#8b8f94'],
  ['red', 'Đỏ', '#c8202b'],
  ['orange', 'Cam', '#ee6c1a'],
  ['yellow', 'Vàng', '#f5c518'],
  ['green', 'Xanh lá', '#1f8a4c'],
  ['teal', 'Xanh ngọc', '#13908a'],
  ['blue', 'Xanh dương', '#2b6fd6'],
  ['navy', 'Xanh navy', '#1c2a52'],
  ['purple', 'Tím', '#6b3fa8'],
  ['pink', 'Hồng', '#ee7fa8'],
  ['beige', 'Be', '#dccfb4'],
];
export const KIT_COLOUR_LABEL: Record<string, string> = Object.fromEntries(
  KIT_COLOUR_TAGS.map(([value, label]) => [value, label]),
);

export const KIT_GROUP_LABEL: Record<KitGroup, string> = {
  national: 'Đội tuyển & CLB',
  custom: 'Tự thiết kế',
};

/** The two kinds of football kit and the printed shirts, each a part of the shop of its own. */
export type ShopSection = KitGroup | 'PRINTED';
export const SHOP_SECTIONS: { type: ShopSection; title: string; tab: string; text: string }[] = [
  {
    type: 'national',
    title: 'Áo đội tuyển & CLB',
    tab: KIT_GROUP_LABEL.national,
    text: 'Áo có sẵn, chỉ thay tên và số của bạn',
  },
  {
    type: 'custom',
    title: 'Áo bóng đá tự thiết kế',
    tab: KIT_GROUP_LABEL.custom,
    text: 'Đổi logo, tên đội, tên và số',
  },
  {
    type: 'PRINTED',
    title: 'Áo in hình',
    tab: 'Áo in hình',
    text: 'Cho lớp, nhóm bạn, công ty và sự kiện',
  },
];

/** Where a template is shown; null for volleyball, which is not offered. */
export function shopSection(t: {
  shirtType: string;
  kitGroup: KitGroup | null;
}): ShopSection | null {
  if (t.shirtType === 'PRINTED') return 'PRINTED';
  return t.shirtType === 'FOOTBALL' ? (t.kitGroup ?? 'custom') : null;
}
export const KIT_CUT_LABEL: Record<KitCut, string> = { men: 'Nam', women: 'Nữ' };
export const KIT_SLEEVE_LABEL: Record<KitSleeve, string> = {
  short: 'Tay ngắn',
  sleeveless: 'Sát nách',
};

/** What one press of "Thiết kế với AI" makes from a kit, and the AI turns it uses. */
export const KIT_MAKES: Record<KitGroup, string> = {
  national: `AI làm luôn mặt sau và ảnh cận, dùng ${KIT_TURNS.national} lượt. Mặt trước giữ nguyên như ảnh mẫu.`,
  custom: `AI làm luôn 3 ảnh: mặt trước, mặt sau và ảnh cận, dùng ${KIT_TURNS.custom} lượt.`,
};
