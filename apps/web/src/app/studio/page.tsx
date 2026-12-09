import { redirect } from 'next/navigation';
import { StudioStart } from '@/components/studio/studio-start';
import { prints, services, teamKits, type Service } from '@/lib/studio-catalog';

export default async function Studio({ searchParams }: { searchParams: Promise<{ mau?: string; loai?: string; phien?: string }> }) {
  const { mau, loai, phien } = await searchParams;
  if (phien && /^[0-9a-f-]{36}$/i.test(phien)) redirect(`/design/${phien}`);
  const print = prints.find(item => item.id === mau);
  const kit = teamKits.find(item => item.id === mau);
  const service = print
    ? 'PRINTED'
    : kit
      ? kit.shirtType
      : loai && Object.hasOwn(services, loai)
        ? (loai as Service)
        : undefined;
  const templateId = print?.id ?? kit?.id;
  return <StudioStart key={templateId ?? service ?? 'new'} service={service} templateId={templateId} />;
}
