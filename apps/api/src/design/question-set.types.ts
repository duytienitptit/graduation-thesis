export interface QuestionOption {
  value: string;
  label: string;
}

/** A colour the customer can pick as an accent. */
export interface ColourChoice {
  value: string;
  label: string;
  hex: string;
}

interface BaseQuestion {
  /** Stable key: answers and the prompt builder use it, so do not rename casually. */
  id: string;
  label: string;
  /** A short line under the label, for questions that need it. */
  hint?: string;
  required: boolean;
  /** Shown only when another question has this answer. */
  visibleWhen?: { questionId: string; equals: string };
  /** Required only when another question has this answer. */
  requiredWhen?: { questionId: string; equals: string };
  /** Asked when the back is made, after the front is chosen, so the first image does not wait for it. */
  atBack?: boolean;
}

export interface ChoiceQuestion extends BaseQuestion {
  type: 'choice';
  options: QuestionOption[];
}

export interface TextQuestion extends BaseQuestion {
  type: 'text' | 'longText';
  placeholder?: string;
}

export interface UploadQuestion extends BaseQuestion {
  type: 'upload';
  maxFiles: number;
}

/** Several picks from a fixed palette. */
export interface ColoursQuestion extends BaseQuestion {
  type: 'colours';
  options: ColourChoice[];
  maxPicks: number;
}

/**
 * The design template the customer started from: a template id for this shirt type,
 * or `none` for "Tự thiết kế từ đầu". The gallery sets it; the page shows it at the top.
 * Templates live in the database, so the session service checks the id, not this question.
 */
export interface TemplateQuestion extends BaseQuestion {
  type: 'template';
}

export type Question =
  ChoiceQuestion | TextQuestion | UploadQuestion | ColoursQuestion | TemplateQuestion;

/** One step of the question page. */
export interface QuestionSection {
  title: string;
  questions: Question[];
}

export interface QuestionSet {
  sections: QuestionSection[];
  /**
   * Ids of questions this set no longer asks. Old drafts may still carry them: saving drops
   * them instead of refusing, and submitted sessions keep them for the prompt.
   */
  retired?: string[];
}
