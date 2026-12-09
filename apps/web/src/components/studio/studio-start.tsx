'use client';

import { useRouter } from 'next/navigation';
import type { Service } from '@/lib/studio-catalog';
import { DesignSetup } from './design-setup';

/**
 * A new design on /studio. Once it is saved, the design lives on its own page, which takes
 * this entry's place in the history: back from the studio shows these questions, answered.
 */
export function StudioStart({ service, templateId }: { service?: Service; templateId?: string }) {
  const router = useRouter();
  return (
    <DesignSetup
      service={service}
      templateId={templateId}
      onReady={(id, generated) =>
        router.replace(generated ? `/design/${id}?buoc=cau-hoi&moi=1` : `/design/${id}`)
      }
    />
  );
}
