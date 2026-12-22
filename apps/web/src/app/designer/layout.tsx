'use client';

import { DesignerInbox } from '@/components/designer-inbox';
import { DesignerNotices } from '@/components/designer-notices';
import { RoleGate } from '@/components/role-gate';

/**
 * Every designer page is a conversation beside the same list. It also counts waiting tasks
 * in the tab title and sends browser notices.
 */
export default function DesignerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <RoleGate roles={['DESIGNER']}>
        {(user) => <DesignerInbox key={user.id}>{children}</DesignerInbox>}
      </RoleGate>
      <DesignerNotices />
    </>
  );
}
