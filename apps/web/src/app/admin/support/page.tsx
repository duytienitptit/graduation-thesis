'use client';

import { RoleGate } from '@/components/role-gate';
import { Tickets } from '@/components/tickets';

export default function AdminSupportPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Tickets admin />}</RoleGate>;
}
