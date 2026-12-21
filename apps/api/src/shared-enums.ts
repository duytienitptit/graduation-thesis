import type { CustomerReply, OrderStatus, Role, ShirtType, TaskStatus } from '@shirt-design/shared';
import type * as Db from './generated/prisma/enums.js';

/**
 * The shared package lists these values by hand for the web app. This fails to compile when the
 * Prisma schema and the package stop agreeing, so a new status cannot reach only one side.
 */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
export const SHARED_ENUMS_MATCH_SCHEMA: [
  Same<Role, Db.Role>,
  Same<ShirtType, Db.ShirtType>,
  Same<OrderStatus, Db.OrderStatus>,
  Same<TaskStatus, Db.TaskStatus>,
  Same<CustomerReply, Db.CustomerReply>,
] = [true, true, true, true, true];
