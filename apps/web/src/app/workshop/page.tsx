'use client';

import { OrderDeskList } from '@/components/order-desk';
import { RoleGate } from '@/components/role-gate';

/** The workshop's home: orders handed off to print. */
export default function WorkshopPage() {
  return (
    <RoleGate roles={['PRODUCTION']}>
      {(user) => <OrderDeskList role={user.role} basePath="/workshop" />}
    </RoleGate>
  );
}
