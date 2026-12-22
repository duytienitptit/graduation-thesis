import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ErrorNote } from '@/components/error-note';
import { KitFromDesign, KitPage } from '@/components/kit/kit-page';
import { loadTemplates } from '@/lib/templates-server';

type Props = {
  params: Promise<{ id: string }>;
  /** `thiet-ke`: the design whose choices the page opens with. */
  searchParams: Promise<{ 'thiet-ke'?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const kit = (await loadTemplates())?.find((t) => t.id === id);
  return { title: kit ? `${kit.name} · FaxTech` : 'Thư viện mẫu · FaxTech' };
}

/** One team kit. A printed shirt has no page of its own: its sample opens in the studio. */
export default async function Kit({ params, searchParams }: Props) {
  const { id } = await params;
  const design = (await searchParams)['thiet-ke'];
  const templates = await loadTemplates();
  if (!templates)
    return (
      <div className="py-12">
        <ErrorNote>Chưa tải được mẫu này. Hãy tải lại trang sau ít phút.</ErrorNote>
      </div>
    );
  const template = templates.find((t) => t.id === id);
  if (!template) notFound();
  if (template.shirtType === 'PRINTED') redirect(`/studio?mau=${template.id}`);
  return design ? (
    <KitFromDesign key={design} designId={design} template={template} />
  ) : (
    <KitPage key={template.id} template={template} />
  );
}
