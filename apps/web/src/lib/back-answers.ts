import type { Answers } from '@/lib/api';
import { LONG_NAME } from '@shirt-design/shared';

export type BackChoice = 'both' | 'name' | 'number' | 'none';

/**
 * What the back prints. It is asked when the back is made, after the front is chosen, or with a
 * designer request. It maps to the API's `atBack` questions with `buildBackAnswers`.
 */
export interface BackValues {
  // Printed shirts
  print: 'plain' | 'printed';
  text: string;
  // Team kits
  choice: BackChoice;
  name: string;
  nameLines: string;
  number: string;
  font: string;
}

export const BACK_CHOICES: { value: BackChoice; label: string }[] = [
  { value: 'both', label: 'Cả tên và số' },
  { value: 'name', label: 'Chỉ in tên' },
  { value: 'number', label: 'Chỉ in số' },
  { value: 'none', label: 'Để trống' },
];

export const FONTS = ['Thể thao góc cạnh', 'Sans serif đậm', 'Bo tròn'];

export const printsName = (choice: BackChoice) => choice === 'both' || choice === 'name';
export const printsNumber = (choice: BackChoice) => choice === 'both' || choice === 'number';
export const isLongName = (name: string) => [...name.trim()].length > LONG_NAME;

/** Every id the back questions use, for both kinds of shirt. */
const BACK_IDS = [
  'back_print',
  'back_description',
  'back_font',
  'name_lines',
  'sample_name',
  'sample_number',
];

/** The back part of saved answers, so answering the first questions again does not lose it. */
export const savedBackAnswers = (answers: Answers): Answers =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => BACK_IDS.includes(id)));

const one = (value: Answers[string] | undefined) => (typeof value === 'string' ? value : '');

/** Reads saved answers back into the form. A team kit nobody was asked about starts with both. */
export function backFromAnswers(answers: Answers): BackValues {
  const name = one(answers.sample_name);
  const number = one(answers.sample_number);
  return {
    print: answers.back_print === 'printed' ? 'printed' : 'plain',
    text: one(answers.back_description),
    choice:
      name && number
        ? 'both'
        : name
          ? 'name'
          : number
            ? 'number'
            : answers.back_print === 'plain'
              ? 'none'
              : 'both',
    name,
    nameLines: one(answers.name_lines),
    number,
    font: one(answers.back_font) || FONTS[0],
  };
}

/** What is still needed before the back can be made, in the customer's words. */
export function missingBack(team: boolean, values: BackValues): string[] {
  if (!team) return values.print === 'printed' && !values.text.trim() ? ['nội dung in'] : [];
  const missing: string[] = [];
  if (printsName(values.choice)) {
    if (!values.name.trim()) missing.push('tên mẫu');
    else if (isLongName(values.name) && !values.nameLines) missing.push('số dòng cho tên dài');
  }
  if (printsNumber(values.choice) && !/^\d{1,3}$/.test(values.number.trim()))
    missing.push('số áo mẫu (0 đến 999)');
  return missing;
}

export function buildBackAnswers(team: boolean, values: BackValues): Answers {
  if (!team) {
    return values.print === 'printed'
      ? { back_print: 'printed', back_description: values.text.trim() }
      : { back_print: 'plain' };
  }
  if (values.choice === 'none') return { back_print: 'plain' };
  const name = printsName(values.choice) ? values.name.trim() : '';
  return {
    back_print: 'printed',
    back_font: values.font.trim(),
    ...(name ? { sample_name: name } : {}),
    ...(isLongName(name) ? { name_lines: values.nameLines } : {}),
    ...(printsNumber(values.choice) ? { sample_number: values.number.trim() } : {}),
  };
}
