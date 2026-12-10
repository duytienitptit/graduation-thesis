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
import { Chips } from './design-setup-parts';

/** What the back prints: name, number and lettering on a team kit, plain or a print otherwise. */
export function BackFields({
  team,
  values,
  onChange,
}: {
  team: boolean;
  values: BackValues;
  onChange: (values: BackValues) => void;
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
      {values.choice !== 'none' && (
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">Kiểu chữ</p>
          <Chips
            label="Kiểu chữ"
            value={FONTS.includes(values.font) ? values.font : ''}
            onChange={(font) => set({ font })}
            options={FONTS.map((font) => ({ value: font, label: font }))}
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
      {values.choice !== 'none' && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Đây là tên và số để xem thử trên mẫu. Tên và số của từng người bạn nhập ở bước Số lượng và
          size.
        </p>
      )}
    </div>
  );
}
