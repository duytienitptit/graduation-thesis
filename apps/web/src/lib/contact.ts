/** The shop's hotline, also its Zalo number. */
export const SHOP_PHONE = '0976897134';
export const SHOP_PHONE_LABEL = '0976 897 134';
export const SHOP_PHONE_URL = `tel:${SHOP_PHONE}`;
export const SHOP_ZALO_URL = `https://zalo.me/${SHOP_PHONE}`;

/** `/support` with the new question's title and text filled in. */
export function supportUrl(subject?: string, body?: string) {
  const query = new URLSearchParams();
  if (subject) query.set('tieu-de', subject);
  if (body) query.set('noi-dung', body);
  const text = query.toString();
  return text ? `/support?${text}` : '/support';
}
