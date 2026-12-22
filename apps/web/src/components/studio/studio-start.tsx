'use client';

import { useRouter } from 'next/navigation';
import { DesignSetup } from './design-setup';

/**
 * A new printed shirt on /studio; a team kit is designed on its own page. Once it is saved, the
 * design lives on its own page, which takes this entry's place in the history: back from the
 * studio shows these questions, answered.
 */
export function StudioStart({ templateId }: { templateId?: string }) {
  const router = useRouter();
  return (
    <DesignSetup
      templateId={templateId}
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
