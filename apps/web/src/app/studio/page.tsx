import { redirect } from 'next/navigation';
import { StudioStart } from '@/components/studio/studio-start';
import { services, type Service } from '@/lib/studio-catalog';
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
  const service =
    template && Object.hasOwn(services, template.shirtType)
      ? (template.shirtType as Service)
      : loai && Object.hasOwn(services, loai)
        ? (loai as Service)
        : undefined;
  const templateId = template?.id;
  return (
    <StudioStart key={templateId ?? service ?? 'new'} service={service} templateId={templateId} />
  );
}
