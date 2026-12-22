/**
 * The shirt types' names. Volleyball is not offered since 2026-12-21; its name stays for designs
 * and orders made before.
 */
export const services = {
  PRINTED: 'Áo in hình',
  FOOTBALL: 'Áo đá bóng',
  VOLLEYBALL: 'Áo bóng chuyền',
} as const;

export type Service = keyof typeof services;
