import type { Answers, DesignTemplate } from '@/lib/api';
import type { Service } from '@/lib/studio-catalog';
import {
  backFromAnswers,
  draftBackAnswers,
  missingBack,
  type BackValues,
} from '@/lib/back-answers';
import { TEXT_STYLES, type PrintSize, type TextStyle } from '@shirt-design/shared';

/** A file picked in the studio: a guest keeps the File until login, a saved draft only has its id. */
export interface StudioFile {
  name: string;
  file?: File;
  id?: string;
}

export type LogoChoice = 'none' | 'generate' | 'upload';
export type PatternChoice = 'template' | 'custom-description' | 'custom-image';

/**
 * Everything the step 1 panels hold. It maps to the API's answers with `buildAnswers`.
 * A printed shirt's back is asked later: see `back-answers.ts`.
 */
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
  // Team kits
  pattern: PatternChoice;
  patternText: string;
  reference?: StudioFile;
  logo: LogoChoice;
  logoFile?: StudioFile;
  logoBrief: string;
  logoPosition: string;
  logoSize: PrintSize;
  teamName: string;
  teamNameSize: PrintSize;
  teamNameFont: TextStyle;
  /** A kit's back, picked while it is previewed. The back card starts from it. */
  back?: BackValues;
}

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

export const PRINT_SIZE_LABELS: { value: PrintSize; label: string }[] = [
  { value: 'small', label: 'Nhỏ' },
  { value: 'medium', label: 'Vừa' },
  { value: 'large', label: 'Lớn' },
];

export const isTeam = (service: Service) => service !== 'PRINTED';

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
    pattern: 'template',
    patternText: '',
    logo: 'none',
    logoBrief: '',
    logoPosition: 'left-chest',
    logoSize: 'medium',
    teamName: '',
    teamNameSize: 'medium',
    teamNameFont: 'block',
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
export function missingItems(values: StudioValues, template?: DesignTemplate): string[] {
  const missing: string[] = [];
  if (!isTeam(values.service)) {
    if (!values.templateId && !values.art && !values.description.trim())
      missing.push('Hình in: chọn mẫu, tải hình hoặc mô tả hình');
    if (!values.colourId) missing.push('Màu áo');
    return missing;
  }
  if (values.pattern === 'template' && !values.templateId)
    missing.push('Mẫu áo: chọn mẫu, mô tả hoặc tải ảnh áo mẫu');
  if (values.pattern === 'custom-description' && !values.patternText.trim())
    missing.push('Mô tả mẫu áo');
  if (values.pattern === 'custom-image' && !values.reference) missing.push('Ảnh áo mẫu');
  // A team kit takes its colours from the design, so it has no colour step.
  const kitGroup = values.pattern === 'template' ? template?.kitGroup : null;
  if (kitGroup !== 'national' && values.logo === 'upload' && !values.logoFile)
    missing.push('Tệp logo');
  // The sample name and number on these kits are replaced, so the AI needs the customer's own.
  if (kitGroup) missing.push(...missingBack(true, values.back ?? backFromAnswers({})));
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
  // Team kits have no notes field since 2026-12-21, so an older draft's note is not sent unseen.
  put('notes', isTeam(values.service) ? '' : values.notes);
  // Only printed shirts have the free text field.
  const text = isTeam(values.service) ? '' : values.text.trim();
  answers.has_text = text ? 'yes' : 'no';
  put('text_content', text);

  if (!isTeam(values.service)) {
    answers.print_placement = values.placement;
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

  // Nothing on a national team's front changes, so its answers are the kit's own.
  if (template?.kitGroup === 'national') {
    return {
      ...answers,
      occasion: 'team',
      style: template.style,
      ...draftBackAnswers(values.back ?? backFromAnswers({}), true),
    };
  }
  const ownStyle = !!template?.kitGroup;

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
  // The side and size of the logo are not asked: it takes the place of the kit's sample logo.
  put('logo_position', '');
  put('logo_size', '');
  put('team_name', values.teamName);
  put('team_name_size', values.teamName.trim() && !ownStyle ? values.teamNameSize : '');
  put('team_name_font', values.teamName.trim() && !ownStyle ? values.teamNameFont : '');
  if (values.back) Object.assign(answers, draftBackAnswers(values.back, ownStyle));
  put('logo_upload', values.logo === 'upload' && ids.logo ? [ids.logo] : undefined);
  put('logo_brief', values.logo === 'generate' ? values.logoBrief : '');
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
const printSize = (value: Answers[string] | undefined): PrintSize =>
  PRINT_SIZE_LABELS.find((size) => size.value === value)?.value ?? 'medium';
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
  values.logoSize = printSize(answers.logo_size);
  values.teamName = one(answers.team_name);
  values.teamNameSize = printSize(answers.team_name_size);
  values.teamNameFont =
    TEXT_STYLES.find((style) => style.value === answers.team_name_font)?.value ?? 'block';
  values.back = backFromAnswers(answers);
  return values;
}

/**
 * The kit page's choices on their way to the studio. Kept in memory, not only in the browser's
 * storage, because the picked logo file would not survive there. A reload falls back to the draft.
 */
let handOff: StudioValues | null = null;

export function handOffKit(values: StudioValues) {
  handOff = values;
  saveLocalDraft(values);
}

/** Keeps the choices for a customer who comes back to the kit page after sending them. */
export function rememberKit(values: StudioValues) {
  handOff = values;
}

/** The choices made on this kit's page, if the customer just came from it. */
export const handedOffKit = (templateId?: string) =>
  templateId && handOff?.templateId === templateId ? handOff : null;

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
  handOff = null;
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}
