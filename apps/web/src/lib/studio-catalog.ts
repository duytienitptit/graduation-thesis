/** The three shirt types a customer starts from. Gallery templates come from the API. */
export const services = {
  PRINTED: 'Áo in hình',
  FOOTBALL: 'Áo đá bóng',
  VOLLEYBALL: 'Áo bóng chuyền',
} as const;

/**
 * What a new design can start from. Volleyball is not offered since 2026-12-21; its name stays
 * above for designs and orders made before.
 */
export const OPEN_SERVICES: Service[] = ['FOOTBALL', 'PRINTED'];

export type Service = keyof typeof services;
