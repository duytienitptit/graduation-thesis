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
