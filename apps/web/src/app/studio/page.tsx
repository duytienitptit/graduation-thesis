import { redirect } from 'next/navigation';
import { StudioStart } from '@/components/studio/studio-start';
import { loadTemplates } from '@/lib/templates-server';

export default async function Studio({
  searchParams,
}: {
  searchParams: Promise<{ mau?: string; loai?: string; phien?: string }>;
}) {
  const { mau, loai, phien } = await searchParams;
  if (phien && /^[0-9a-f-]{36}$/i.test(phien)) redirect(`/design/${phien}`);
  // Only a template shown in the gallery starts the studio; a hidden one is ignored.
  const template = mau ? (await loadTemplates())?.find((item) => item.id === mau) : undefined;
  // A team kit is designed on its own page.
  if (template && template.shirtType !== 'PRINTED') redirect(`/gallery/${template.id}`);
  // Every design starts from a sample, so the bare address opens the gallery.
  if (!template && loai !== 'PRINTED') redirect('/gallery');
  return <StudioStart key={template?.id ?? 'PRINTED'} templateId={template?.id} />;
}
