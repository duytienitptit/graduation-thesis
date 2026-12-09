/** The three shirt types a customer starts from. Gallery templates come from the API. */
export const services = {
  PRINTED: 'Áo in hình',
  FOOTBALL: 'Áo đá bóng',
  VOLLEYBALL: 'Áo bóng chuyền',
} as const;

export type Service = keyof typeof services;
