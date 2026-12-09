import type { Answers, DesignTemplate } from '@/lib/api';
import type { Service } from '@/lib/studio-catalog';
import { LONG_NAME } from '@shirt-design/shared';

/** A file picked in the studio: a guest keeps the File until login, a saved draft only has its id. */
export interface StudioFile {
  name: string;
  file?: File;
  id?: string;
}

export type BackChoice = 'both' | 'name' | 'number' | 'none';
export type LogoChoice = 'none' | 'generate' | 'upload';
export type PatternChoice = 'template' | 'custom-description' | 'custom-image';

/** Everything the step 1 panels hold. It maps to the API's answers with `buildAnswers`. */
export interface StudioValues {
  service: Service;
  templateId: string;
  colourId: string;
  notes: string;
  /** Printed shirts only: the extra text. Always empty for team kits. */
  text: string;
  // Printed shirts
  art?: StudioFile;
  description: string;
  imageStyle: string;
  placement: string;
  backPrint: 'plain' | 'printed';
  backText: string;
  // Team kits
  pattern: PatternChoice;
  patternText: string;
  reference?: StudioFile;
  logo: LogoChoice;
  logoFile?: StudioFile;
  logoBrief: string;
  logoPosition: string;
  back: BackChoice;
  sampleName: string;
  nameLines: string;
  sampleNumber: string;
  font: string;
}

export { LONG_NAME };

export const PLACEMENTS = [
  { value: 'large-centre-chest', label: 'Giữa ngực' },
  { value: 'small-left-chest', label: 'Nhỏ ở ngực trái' },
  { value: 'full-front', label: 'Phủ mặt trước' },
];

export const IMAGE_STYLES = [
  { value: 'cartoon', label: 'Hoạt hình' },
  { value: 'hand-drawn', label: 'Vẽ tay' },
  { value: 'photo', label: 'Giống ảnh chụp' },
  { value: 'text-only', label: 'Chỉ có chữ' },
];

export const LOGO_POSITIONS = [
  { value: 'left-chest', label: 'Ngực trái' },
  { value: 'right-chest', label: 'Ngực phải' },
  { value: 'centre-chest', label: 'Giữa ngực' },
];

export const BACK_CHOICES: { value: BackChoice; label: string }[] = [
  { value: 'both', label: 'Cả tên và số' },
  { value: 'name', label: 'Chỉ in tên' },
  { value: 'number', label: 'Chỉ in số' },
  { value: 'none', label: 'Để trống' },
];

export const FONTS = ['Thể thao góc cạnh', 'Sans serif đậm', 'Bo tròn'];

export const isTeam = (service: Service) => service !== 'PRINTED';
export const printsName = (back: BackChoice) => back === 'both' || back === 'name';
export const printsNumber = (back: BackChoice) => back === 'both' || back === 'number';

export function emptyValues(service: Service, templateId = ''): StudioValues {
  return {
    service,
    templateId,
    colourId: '',
    notes: '',
    text: '',
    description: '',
    imageStyle: 'cartoon',
    placement: 'large-centre-chest',
    backPrint: 'plain',
    backText: '',
    pattern: 'template',
    patternText: '',
    logo: 'none',
    logoBrief: '',
    logoPosition: 'left-chest',
    back: 'both',
    sampleName: '',
    nameLines: '',
    sampleNumber: '',
    font: FONTS[0],
  };
}

/** Choosing a template copies the parts of it that the panels show. */
export function applyTemplate(values: StudioValues, template?: DesignTemplate): StudioValues {
  if (!template) return { ...values, templateId: '' };
  const d = template.defaults;
  const text = d.has_text === 'yes' && typeof d.text_content === 'string' ? d.text_content : '';
  return isTeam(values.service)
    ? { ...values, templateId: template.id, pattern: 'template' }
    : {
        ...values,
        templateId: template.id,
        text,
        placement: typeof d.print_placement === 'string' ? d.print_placement : values.placement,
        imageStyle: typeof d.image_style === 'string' ? d.image_style : values.imageStyle,
      };
}

/** What is still needed before the first image, in the customer's words. */
export function missingItems(values: StudioValues): string[] {
  const missing: string[] = [];
  if (!isTeam(values.service)) {
    if (!values.templateId && !values.art && !values.description.trim())
      missing.push('Hình in: chọn mẫu, tải hình hoặc mô tả hình');
    if (!values.colourId) missing.push('Màu áo');
    if (values.backPrint === 'printed' && !values.backText.trim())
      missing.push('Nội dung in mặt sau');
    return missing;
  }
  if (values.pattern === 'template' && !values.templateId)
    missing.push('Mẫu áo: chọn mẫu, mô tả hoặc tải ảnh áo mẫu');
  if (values.pattern === 'custom-description' && !values.patternText.trim())
    missing.push('Mô tả mẫu áo');
  if (values.pattern === 'custom-image' && !values.reference) missing.push('Ảnh áo mẫu');
  // A team kit takes its colours from the design, so it has no colour step.
  if (values.logo === 'upload' && !values.logoFile) missing.push('Tệp logo');
  if (printsName(values.back) && !values.sampleName.trim()) missing.push('Tên mẫu ở lưng áo');
  if (
    printsName(values.back) &&
    [...values.sampleName.trim()].length > LONG_NAME &&
    !values.nameLines
  ) {
    missing.push('Số dòng cho tên dài');
  }
  if (printsNumber(values.back) && !/^\d{1,3}$/.test(values.sampleNumber.trim()))
    missing.push('Số áo mẫu (0 đến 999)');
  return missing;
}

/** Uses the template only when no own artwork replaces it. */
export const effectiveTemplate = (values: StudioValues) =>
  !isTeam(values.service) && values.art
    ? ''
    : isTeam(values.service) && values.pattern !== 'template'
      ? ''
      : values.templateId;

/**
 * The API's answers for these values. `ids` are the uploaded file ids.
 * Empty values are left out, so a partial draft still saves.
 */
export function buildAnswers(
  values: StudioValues,
  template: DesignTemplate | undefined,
  ids: { art?: string; logo?: string; reference?: string },
): Answers {
  const answers: Answers = template
    ? { ...template.defaults, template: template.id }
    : { template: 'none' };
  const put = (key: string, value: string | string[] | undefined) => {
    if (Array.isArray(value) ? value.length : value?.trim())
      answers[key] = Array.isArray(value) ? value : value!.trim();
    else delete answers[key];
  };
  put('notes', values.notes);
  // Only printed shirts have the free text field.
  const text = isTeam(values.service) ? '' : values.text.trim();
  answers.has_text = text ? 'yes' : 'no';
  put('text_content', text);

  if (!isTeam(values.service)) {
    Object.assign(answers, {
      print_placement: values.placement,
      back_print: values.backPrint,
    });
    put('back_description', values.backPrint === 'printed' ? values.backText : '');
    if (ids.art) {
      Object.assign(answers, {
        occasion: 'personal',
        style: 'minimal',
        theme: 'other',
        main_image: 'In đúng hình khách tải lên, giữ các chi tiết và chữ gốc.',
        image_style: 'photo',
        reference_upload: [ids.art],
      });
      if (values.description.trim()) answers.main_image += ` ${values.description.trim()}`;
    } else if (!template) {
      Object.assign(answers, {
        occasion: 'personal',
        style: 'minimal',
        theme: 'other',
        image_style: values.imageStyle,
      });
      put('main_image', values.description);
    } else {
      answers.image_style = values.imageStyle;
      put('main_image', values.description);
    }
    return answers;
  }

  Object.assign(answers, {
    occasion: 'team',
    style: template?.style ?? 'classic',
    has_logo: values.logo === 'none' ? 'no' : 'yes',
  });
  if (!template) {
    answers.pattern = values.pattern === 'template' ? 'custom-description' : values.pattern;
    put('pattern_description', values.pattern === 'custom-description' ? values.patternText : '');
    put(
      'reference_upload',
      values.pattern === 'custom-image' && ids.reference ? [ids.reference] : undefined,
    );
  }
  put('logo_position', values.logo === 'none' ? '' : values.logoPosition);
  put('logo_upload', values.logo === 'upload' && ids.logo ? [ids.logo] : undefined);
  put('logo_brief', values.logo === 'generate' ? values.logoBrief : '');
  const name = printsName(values.back) ? values.sampleName : '';
  put('sample_name', name);
  put('name_lines', name && [...name.trim()].length > LONG_NAME ? values.nameLines : '');
  put('sample_number', printsNumber(values.back) ? values.sampleNumber : '');
  put('back_font', values.back !== 'none' || text ? values.font : '');
  if (values.service === 'FOOTBALL') answers.collar ??= 'round';
  else
    Object.assign(answers, {
      sleeve: answers.sleeve ?? 'short',
      libero: answers.libero ?? 'no',
      number_position: answers.number_position ?? 'back',
    });
  return answers;
}

const one = (value: Answers[string] | undefined) => (typeof value === 'string' ? value : '');
const firstId = (value: Answers[string] | undefined) =>
  Array.isArray(value) ? value[0] : undefined;

/** Reads a saved draft back into the panels. */
export function valuesFromAnswers(
  service: Service,
  answers: Answers,
  colourId: string,
): StudioValues {
  const values = emptyValues(service);
  const template = one(answers.template);
  values.templateId = template && template !== 'none' ? template : '';
  values.colourId = colourId;
  values.notes = one(answers.notes);
  values.text = answers.has_text === 'yes' && !isTeam(service) ? one(answers.text_content) : '';
  if (!isTeam(service)) {
    values.placement = one(answers.print_placement) || values.placement;
    values.imageStyle = one(answers.image_style) || values.imageStyle;
    values.backPrint = answers.back_print === 'printed' ? 'printed' : 'plain';
    values.backText = one(answers.back_description);
    const art = firstId(answers.reference_upload);
    if (art && !values.templateId) values.art = { id: art, name: 'Hình đã tải lên' };
    const main = one(answers.main_image)
      .replace('In đúng hình khách tải lên, giữ các chi tiết và chữ gốc.', '')
      .trim();
    values.description = main;
    return values;
  }
  const pattern = one(answers.pattern);
  if (!values.templateId && (pattern === 'custom-description' || pattern === 'custom-image'))
    values.pattern = pattern;
  values.patternText = one(answers.pattern_description);
  const reference = firstId(answers.reference_upload);
  if (reference) values.reference = { id: reference, name: 'Ảnh áo mẫu đã tải lên' };
  const logo = firstId(answers.logo_upload);
  values.logo = answers.has_logo !== 'yes' ? 'none' : logo ? 'upload' : 'generate';
  if (logo) values.logoFile = { id: logo, name: 'Logo đã tải lên' };
  values.logoBrief = one(answers.logo_brief);
  values.logoPosition = one(answers.logo_position) || values.logoPosition;
  values.sampleName = one(answers.sample_name);
  values.sampleNumber = one(answers.sample_number);
  values.nameLines = one(answers.name_lines);
  values.font = one(answers.back_font) || values.font;
  values.back =
    values.sampleName && values.sampleNumber
      ? 'both'
      : values.sampleName
        ? 'name'
        : values.sampleNumber
          ? 'number'
          : 'none';
  return values;
}

const DRAFT_KEY = 'faxtech-studio-draft';

/** A guest's draft stays in this browser. Files are not kept. */
export function saveLocalDraft(values: StudioValues) {
  try {
    const strip = (file?: StudioFile) => (file?.id ? { id: file.id, name: file.name } : undefined);
    const kept = {
      ...values,
      art: strip(values.art),
      reference: strip(values.reference),
      logoFile: strip(values.logoFile),
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(kept));
  } catch {
    // Private mode or a full store: the draft is only lost on reload.
  }
}

export function loadLocalDraft(): StudioValues | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudioValues;
    if (!parsed?.service) return null;
    return { ...emptyValues(parsed.service), ...parsed };
  } catch {
    return null;
  }
}

export function clearLocalDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}
