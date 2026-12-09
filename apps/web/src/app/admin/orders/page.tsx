'use client';

import { OrderDeskList } from '@/components/order-desk';
import { RoleGate } from '@/components/role-gate';

export default function AdminOrdersPage() {
  return (
    <RoleGate roles={['ADMIN']}>
      {(user) => <OrderDeskList role={user.role} basePath="/admin/orders" />}
    </RoleGate>
  );
}
