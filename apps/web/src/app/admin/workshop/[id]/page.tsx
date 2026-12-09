'use client';

import { useParams } from 'next/navigation';
import { OrderDeskDetail } from '@/components/order-desk';
import { RoleGate } from '@/components/role-gate';

export default function AdminWorkshopOrderPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleGate roles={['ADMIN']}>
      {(user) => (
        <OrderDeskDetail id={id} role={user.role} basePath="/admin/workshop" workshopManagement />
      )}
    </RoleGate>
  );
}
