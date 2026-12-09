import { DesignerNotices } from '@/components/designer-notices';

/** Every designer page counts waiting tasks in the tab title and sends browser notices. */
export default function DesignerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <DesignerNotices />
    </>
  );
}
