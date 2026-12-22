'use client';

import { FieldLabel, Input } from '@/components/ui/input';
import { Chips, FilePick } from '@/components/studio/design-setup-parts';
import { faceStyle } from '@/lib/lettering';
import { cn } from '@/lib/utils';
import { TEXT_STYLES, type NumberStyle, type TextStyle } from '@shirt-design/shared';
import { PRINT_SIZE_LABELS, type LogoChoice, type StudioValues } from '@/lib/studio-answers';

/** Styles shown in their own font, so the customer picks by eye. */
export function StylePick<T extends TextStyle | NumberStyle>({
  label,
  options,
  value,
  onChange,
  sample,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  /** Empty when the customer typed a font of their own. */
  value: T | '';
  onChange: (value: T) => void;
  /** Drawn in each style above its name; without it the name itself is drawn. */
  sample?: string;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">{label}</p>
      <div role="group" aria-label={label} className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-label={option.label}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border px-1.5 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              value === option.value
                ? 'border-foreground bg-foreground text-background'
                : 'border-input bg-background hover:border-foreground',
            )}
          >
            <span
              className="max-w-full truncate text-xl leading-tight"
              style={faceStyle(option.value)}
            >
              {sample || 'Tên đội'}
            </span>
            <span className="text-xs">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

type Set = (patch: Partial<StudioValues>) => void;

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-semibold">{label}</p>
      {children}
    </div>
  );
}

/**
 * Logo: none, uploaded or drawn by the AI. Its place and size are the design's own, so they are not
 * asked.
 */
export function LogoChoices({
  values,
  set,
  ownStyle = false,
}: {
  values: StudioValues;
  set: Set;
  /** The kit shows a sample logo, which the customer's own replaces. */
  ownStyle?: boolean;
}) {
  return (
    <>
      <Chips<LogoChoice>
        label="Logo"
        value={values.logo}
        onChange={(logo) => set({ logo })}
        options={[
          { value: 'none', label: 'Không dùng logo' },
          { value: 'upload', label: 'Tải logo có sẵn' },
          { value: 'generate', label: 'Nhờ AI tạo logo' },
        ]}
      />
      {values.logo === 'generate' && (
        <FieldLabel>
          <span>Logo có hình gì, màu gì?</span>
          <Input
            maxLength={300}
            value={values.logoBrief}
            onChange={(e) => set({ logoBrief: e.target.value })}
            placeholder='Ví dụ: đầu sói xám, chữ "SÓI XÁM"'
          />
          <span className="text-xs text-muted-foreground">
            Chữ trong logo nên để trong ngoặc kép. Đã có logo thật? Chọn “Tải logo có sẵn”, vì AI
            chỉ vẽ logo mới, không vẽ lại đúng logo đó.
          </span>
        </FieldLabel>
      )}
      {values.logo === 'upload' && (
        <FilePick
          label="Tải logo lên"
          file={values.logoFile}
          onPick={(file) => set({ logoFile: { name: file.name, file } })}
          onClear={() => set({ logoFile: undefined })}
        />
      )}
      {values.logo !== 'none' && ownStyle && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Logo của bạn nằm đúng chỗ và đúng cỡ của logo mẫu.
        </p>
      )}
    </>
  );
}

/** The team name across the chest, always centred. */
export function TeamNameChoices({
  values,
  set,
  ownStyle = false,
}: {
  values: StudioValues;
  set: Set;
  /** The kit's design has its own lettering, so only the words change. */
  ownStyle?: boolean;
}) {
  return (
    <>
      <FieldLabel>
        <span>Tên đội in giữa ngực (không bắt buộc)</span>
        <Input
          maxLength={40}
          value={values.teamName}
          onChange={(e) => set({ teamName: e.target.value })}
          placeholder="Ví dụ: FC HOÀNG MAI"
        />
      </FieldLabel>
      {ownStyle ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Chữ theo kiểu có sẵn của mẫu. Để trống thì áo không in chữ ở ngực.
        </p>
      ) : (
        <>
          <Choice label="Cỡ chữ tên đội">
            <Chips
              label="Cỡ chữ tên đội"
              options={PRINT_SIZE_LABELS}
              value={values.teamNameSize}
              onChange={(teamNameSize) => set({ teamNameSize })}
            />
          </Choice>
          <StylePick
            label="Kiểu chữ tên đội"
            options={TEXT_STYLES}
            value={values.teamNameFont}
            onChange={(teamNameFont) => set({ teamNameFont })}
          />
        </>
      )}
    </>
  );
}
