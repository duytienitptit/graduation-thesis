import type { ViewVersion } from '@/lib/api';
import { cn } from '@/lib/utils';

/** What made this image, in a few words. */
function madeBy(version: ViewVersion, index: number) {
  if (version.source === 'DESIGNER') return 'designer làm';
  if (version.editRequest) return version.editRequest;
  return index === 0 ? 'bản đầu tiên' : 'AI vẽ lại';
}

/** Every image one view has had. The one picked is what the view's buttons work on. */
export function ViewVersions({
  label,
  versions,
  shownId,
  approvedId,
  disabled,
  onPick,
}: {
  label: string;
  versions: ViewVersion[];
  shownId: string | null;
  /** Set once the view is approved: the others are then only to look at. */
  approvedId: string | null;
  disabled: boolean;
  onPick: (version: ViewVersion) => void;
}) {
  if (versions.length < 2) return null;
  const shown = versions.findIndex((version) => version.id === shownId);
  return (
    <div className="mt-3" data-testid="view-versions">
      <ol
        aria-label={`Các phiên bản của ${label.toLowerCase()}`}
        className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1"
      >
        {versions.map((version, index) => (
          <li key={version.id} className="shrink-0">
            <button
              type="button"
              aria-current={index === shown}
              aria-label={`Xem bản ${index + 1}: ${madeBy(version, index)}`}
              disabled={disabled}
              onClick={() => onPick(version)}
              className={cn(
                'block w-14 rounded-sm text-center text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                index === shown ? 'font-medium text-foreground' : 'text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'block size-14 overflow-hidden rounded-sm border bg-surface-stone p-0.5 transition-colors',
                  index === shown
                    ? 'border-foreground ring-1 ring-foreground'
                    : 'border-border hover:border-foreground',
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
                <img src={version.imageUrl} alt="" className="size-full object-contain" />
              </span>
              <span className="mt-1 block">Bản {index + 1}</span>
            </button>
          </li>
        ))}
      </ol>
      {shown >= 0 && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          Đang xem bản {shown + 1}: {madeBy(versions[shown], shown)}.
          {approvedId &&
            approvedId !== shownId &&
            ` Bản đã duyệt là bản ${versions.findIndex((version) => version.id === approvedId) + 1}.`}
        </p>
      )}
    </div>
  );
}
