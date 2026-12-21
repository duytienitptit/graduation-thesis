'use client';

import { FieldLabel, Input } from '@/components/ui/input';
import {
  BACK_CHOICES,
  FONTS,
  isLongName,
  printsName,
  printsNumber,
  type BackValues,
} from '@/lib/back-answers';
import { StylePick } from '@/components/kit/kit-choices';
import { NUMBER_STYLES, TEXT_STYLES } from '@shirt-design/shared';
import { Chips } from './design-setup-parts';

/** What the back prints: name, number and lettering on a team kit, plain or a print otherwise. */
export function BackFields({
  team,
  values,
  onChange,
  ownStyle = false,
}: {
  team: boolean;
  values: BackValues;
  onChange: (values: BackValues) => void;
  /** The kit's design has its own lettering, so there is no font to pick. */
  ownStyle?: boolean;
}) {
  const set = (patch: Partial<BackValues>) => onChange({ ...values, ...patch });

  if (!team) {
    return (
      <div className="space-y-3">
        <Chips
          label="Mặt sau"
          value={values.print}
          onChange={(print) => set({ print })}
          options={[
            { value: 'plain', label: 'Để trơn' },
            { value: 'printed', label: 'Có in' },
          ]}
        />
        {values.print === 'printed' && (
          <FieldLabel>
            <span>Mặt sau in gì?</span>
            <Input
              maxLength={300}
              value={values.text}
              onChange={(e) => set({ text: e.target.value })}
              placeholder="Ví dụ: chữ CLASS OF 2026 nhỏ giữa lưng"
            />
          </FieldLabel>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Chips
        label="In sau lưng"
        options={BACK_CHOICES}
        value={values.choice}
        onChange={(choice) => set({ choice })}
      />
      {values.choice !== 'none' && (
        <p className="text-sm leading-relaxed">
          {values.choice === 'number'
            ? 'Hãy chọn 1 số bất kì để xem trước mặt sau nhé.'
            : 'Hãy chọn 1 tên bất kì để xem trước mặt sau nhé.'}
        </p>
      )}
      {printsName(values.choice) && (
        <FieldLabel>
          <span>Tên mẫu</span>
          <Input
            maxLength={40}
            value={values.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Ví dụ: MINH ANH"
          />
        </FieldLabel>
      )}
      {printsName(values.choice) && isLongName(values.name) && (
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">Tên dài: in mấy dòng?</p>
          <Chips
            label="Số dòng cho tên dài"
            value={values.nameLines}
            onChange={(nameLines) => set({ nameLines })}
            options={[
              { value: '1', label: 'Một dòng' },
              { value: '2', label: 'Hai dòng' },
            ]}
          />
        </div>
      )}
      {printsNumber(values.choice) && (
        <FieldLabel>
          <span>Số áo mẫu</span>
          <Input
            inputMode="numeric"
            maxLength={3}
            value={values.number}
            onChange={(e) => set({ number: e.target.value.replace(/\D/g, '') })}
            placeholder="Ví dụ: 10"
          />
        </FieldLabel>
      )}
      {!ownStyle && printsName(values.choice) && (
        <div className="space-y-1.5">
          <StylePick
            label="Kiểu chữ tên"
            options={TEXT_STYLES}
            value={TEXT_STYLES.find((style) => style.label === values.font)?.value ?? ''}
            onChange={(font) =>
              set({ font: TEXT_STYLES.find((style) => style.value === font)!.label })
            }
            sample="Minh"
          />
          <Input
            aria-label="Hoặc nhập tên font"
            maxLength={60}
            value={FONTS.includes(values.font) ? '' : values.font}
            onChange={(e) => set({ font: e.target.value || FONTS[0] })}
            placeholder="Hoặc nhập tên font bạn thích"
          />
        </div>
      )}
      {!ownStyle && printsNumber(values.choice) && (
        <StylePick
          label="Kiểu số"
          options={NUMBER_STYLES}
          value={values.numberFont}
          onChange={(numberFont) => set({ numberFont })}
          sample={values.number || '10'}
        />
      )}
      {values.choice !== 'none' && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Tên và số của từng người bạn nhập ở bước Số lượng và size.
        </p>
      )}
    </div>
  );
}
