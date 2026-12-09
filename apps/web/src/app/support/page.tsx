'use client';

import { RoleGate } from '@/components/role-gate';
import { Tickets } from '@/components/tickets';

/** Customers, designers and the workshop ask the shop for help here. */
export default function SupportPage() {
  return (
    <RoleGate roles={['CUSTOMER', 'DESIGNER', 'PRODUCTION']}>
      {() => <Tickets admin={false} />}
    </RoleGate>
  );
}
