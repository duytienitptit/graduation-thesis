'use client';

import { useRouter } from 'next/navigation';
import type { Service } from '@/lib/studio-catalog';
import { DesignSetup } from './design-setup';

/**
 * A new design on /studio. Once it is saved, the design lives on its own page, which takes
 * this entry's place in the history: back from the studio shows these questions, answered.
 */
export function StudioStart({
  service,
  templateId,
  withDesigner,
}: {
  service?: Service;
  templateId?: string;
  /** The customer pressed "Nhờ designer" on the kit page, so that is the main button here. */
  withDesigner?: boolean;
}) {
  const router = useRouter();
  return (
    <DesignSetup
      service={service}
      templateId={templateId}
      withDesigner={withDesigner}
      onReady={(id, goal) =>
        router.replace(
          goal === 'save'
            ? `/design/${id}`
            : `/design/${id}?buoc=cau-hoi&moi=1${goal === 'designer' ? '&designer=1' : ''}`,
        )
      }
    />
  );
}
