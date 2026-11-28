'use client';

import { useParams } from 'next/navigation';
import { OrderDeskDetail } from '@/components/order-desk';
import { RoleGate } from '@/components/role-gate';

export default function WorkshopOrderPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleGate roles={['PRODUCTION']}>
      {(user) => <OrderDeskDetail id={id} role={user.role} basePath="/workshop" />}
    </RoleGate>
  );
}
