'use client';

import { AdminWorkshop } from '@/components/admin-workshop';
import { RoleGate } from '@/components/role-gate';

export default function AdminWorkshopPage() {
  return <RoleGate roles={['ADMIN']}>{() => <AdminWorkshop />}</RoleGate>;
}
