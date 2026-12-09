export const ROLES = ['CUSTOMER', 'DESIGNER', 'ADMIN', 'PRODUCTION'] as const;
export type Role = (typeof ROLES)[number];
