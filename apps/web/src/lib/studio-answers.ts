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

/** A printed shirt starts from a print in the gallery, or from the customer's own. */
export type PrintWay = 'template' | 'own';

export type LogoChoice = 'none' | 'generate' | 'upload';

/**
 * Everything a customer chooses before the first image: on the kit page for a team kit, in the
 * studio's step 1 for a printed shirt. It maps to the API's answers with `buildAnswers`.
 * A printed shirt's back is asked later: see `back-answers.ts`.
 */
export interface StudioValues {
  service: Service;
  templateId: string;
  /** Printed shirts. A print from the gallery starts on the shirt its picture shows. */
  colourId: string;
  // Printed shirts
  way: PrintWay;
  art?: StudioFile;
  /** What the customer's own print shows. */
  description: string;
  // Team kits
  logo: LogoChoice;
  logoFile?: StudioFile;
  logoBrief: string;
  teamName: string;
  teamNameSize: PrintSize;
  teamNameFont: TextStyle;
  /** A kit's back, picked while it is previewed. The back card starts from it. */
  back?: BackValues;
}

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
    way: templateId ? 'template' : 'own',
    description: '',
    logo: 'none',
    logoBrief: '',
    teamName: '',
    teamNameSize: 'medium',
    teamNameFont: 'block',
  };
}

/** Choosing a template, or none. */
export function applyTemplate(values: StudioValues, template?: DesignTemplate): StudioValues {
  return {
    ...values,
    templateId: template?.id ?? '',
    colourId: isTeam(values.service) ? values.colourId : (template?.colour ?? ''),
  };
}

/** What is still needed before the first image, in the customer's words. */
export function missingItems(values: StudioValues, template?: DesignTemplate): string[] {
  const missing: string[] = [];
  if (!isTeam(values.service)) {
    if (values.way === 'template') return template ? [] : ['Mẫu hình in'];
    if (!values.art && !values.description.trim())
      missing.push('Hình in: tải hình hoặc mô tả hình');
    if (!values.colourId) missing.push('Màu áo');
    return missing;
  }
  // A team kit takes its colours from the design, so it has no colour step.
  const kitGroup = template?.kitGroup;
  if (kitGroup !== 'national' && values.logo === 'upload' && !values.logoFile)
    missing.push('Tệp logo');
  // The sample name and number on these kits are replaced, so the AI needs the customer's own.
  if (kitGroup) missing.push(...missingBack(true, values.back ?? backFromAnswers({})));
  return missing;
}

/** The template in use: none for the customer's own print. */
export const effectiveTemplate = (values: StudioValues) =>
  !isTeam(values.service) && values.way === 'own' ? '' : values.templateId;

/** Sent when the customer only uploads a picture, so the AI and the designer know to print it as is. */
const PRINT_AS_IS = 'In đúng hình khách tải lên, giữ các chi tiết và chữ gốc.';

/**
 * The API's answers for these values. `ids` are the uploaded file ids.
 * Empty values are left out, so a partial draft still saves.
 */
export function buildAnswers(
  values: StudioValues,
  template: DesignTemplate | undefined,
  ids: { art?: string; logo?: string },
): Answers {
  const answers: Answers = template
    ? { ...template.defaults, template: template.id }
    : { template: 'none' };
  const put = (key: string, value: string | string[] | undefined) => {
    if (Array.isArray(value) ? value.length : value?.trim())
      answers[key] = Array.isArray(value) ? value : value!.trim();
    else delete answers[key];
  };
  if (!isTeam(values.service)) {
    if (!template) {
      put('main_image', values.description);
      answers.main_image ??= PRINT_AS_IS;
      put('reference_upload', ids.art ? [ids.art] : undefined);
    }
    return answers;
  }
  answers.has_text = 'no';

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
  // The side and size of the logo are not asked: it takes the place of the kit's sample logo.
  put('logo_position', '');
  put('logo_size', '');
  put('team_name', values.teamName);
  put('team_name_size', values.teamName.trim() && !ownStyle ? values.teamNameSize : '');
  put('team_name_font', values.teamName.trim() && !ownStyle ? values.teamNameFont : '');
  if (values.back) Object.assign(answers, draftBackAnswers(values.back, ownStyle));
  put('logo_upload', values.logo === 'upload' && ids.logo ? [ids.logo] : undefined);
  put('logo_brief', values.logo === 'generate' ? values.logoBrief : '');
  answers.collar ??= 'round';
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
  if (!isTeam(service)) {
    const art = firstId(answers.reference_upload);
    if (art && !values.templateId) values.art = { id: art, name: 'Hình đã tải lên' };
    values.description = one(answers.main_image).replace(PRINT_AS_IS, '').trim();
    values.way = values.templateId ? 'template' : 'own';
    return values;
  }
  const logo = firstId(answers.logo_upload);
  values.logo = answers.has_logo !== 'yes' ? 'none' : logo ? 'upload' : 'generate';
  if (logo) values.logoFile = { id: logo, name: 'Logo đã tải lên' };
  values.logoBrief = one(answers.logo_brief);
  values.teamName = one(answers.team_name);
  values.teamNameSize = printSize(answers.team_name_size);
  values.teamNameFont =
    TEXT_STYLES.find((style) => style.value === answers.team_name_font)?.value ?? 'block';
  values.back = backFromAnswers(answers);
  return values;
}

/**
 * The kit page's choices, for a customer who comes back to it after sending them. Kept in memory,
 * because a picked logo file would not survive in the browser's storage.
 */
let handOff: StudioValues | null = null;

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
