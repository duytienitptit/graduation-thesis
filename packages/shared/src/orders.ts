import type { Role } from './accounts.js';

export const ORDER_STATUSES = [
  'WAITING_CONTACT',
  'CALLBACK',
  'NEGOTIATING',
  'CONFIRMED',
  'CANCELLED',
  'HANDED_OFF',
  'RECEIVED',
  'IN_PRODUCTION',
  'PRODUCED',
  'SHIPPED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Still being agreed by phone. */
export const OPEN_STATUSES = [
  'WAITING_CONTACT',
  'CALLBACK',
  'NEGOTIATING',
] as const satisfies readonly OrderStatus[];
/** What the workshop may see. */
export const WORKSHOP_STATUSES = [
  'HANDED_OFF',
  'RECEIVED',
  'IN_PRODUCTION',
  'PRODUCED',
  'SHIPPED',
] as const satisfies readonly OrderStatus[];

/** In the order the desks show their buttons: cancelling comes last among a manager's choices. */
export const ORDER_ACTIONS = [
  'CALLBACK',
  'ADJUST',
  'CONFIRM',
  'HANDOFF',
  'CANCEL',
  'RECEIVE',
  'START_PRODUCTION',
  'COMPLETE_PRODUCTION',
  'SHIP',
] as const;
export type OrderAction = (typeof ORDER_ACTIONS)[number];

/** The workshop's actions; every other action is a manager's. */
export const WORKSHOP_ACTIONS = [
  'RECEIVE',
  'START_PRODUCTION',
  'COMPLETE_PRODUCTION',
  'SHIP',
] as const satisfies readonly OrderAction[];

/** The statuses each action may start from (stages D and E of the overview). */
export const ACTION_FROM: Record<OrderAction, readonly OrderStatus[]> = {
  CALLBACK: OPEN_STATUSES,
  ADJUST: OPEN_STATUSES,
  CANCEL: [...OPEN_STATUSES, 'CONFIRMED'],
  CONFIRM: OPEN_STATUSES,
  HANDOFF: ['CONFIRMED'],
  RECEIVE: ['HANDED_OFF'],
  START_PRODUCTION: ['RECEIVED'],
  COMPLETE_PRODUCTION: ['IN_PRODUCTION'],
  SHIP: ['PRODUCED'],
};

/** The one role that may take an action. */
export function actionRole(action: OrderAction): Role {
  return (WORKSHOP_ACTIONS as readonly OrderAction[]).includes(action) ? 'PRODUCTION' : 'ADMIN';
}

/** The actions a role may take on an order in this status, in the order the desk shows them. */
export function actionsFor(role: Role, status: OrderStatus): OrderAction[] {
  return ORDER_ACTIONS.filter(
    (action) => actionRole(action) === role && ACTION_FROM[action].includes(status),
  );
}

/** Whether the workshop has the order: handed off or later. */
export function isWorkshopStatus(status: OrderStatus) {
  return (WORKSHOP_STATUSES as readonly OrderStatus[]).includes(status);
}
