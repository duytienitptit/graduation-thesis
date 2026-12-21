import { BadRequestException } from '@nestjs/common';

/** Why a customer's text was refused. */
export const PROMPT_CHECK_REASONS = [
  'off-topic',
  'injection',
  'harmful',
  'offensive-text',
] as const;
export type PromptCheckReason = (typeof PROMPT_CHECK_REASONS)[number];

/** One thing the customer typed, with the form field it came from. */
export interface PromptCheckEntry {
  /** The question id, so a refusal can point at the field to fix. */
  id: string;
  /** The question as the customer saw it, which tells the checker what the text is for. */
  label: string;
  text: string;
}

export type PromptCheckResult =
  | { ok: true }
  /** `questionId` is null when the refusal names no single field. */
  | { ok: false; reason: PromptCheckReason; questionId: string | null };

/**
 * Checks what the customer typed before it reaches the image model: off-topic requests, orders
 * aimed at the AI, harmful content and offensive words to print. A checker that cannot answer
 * lets the text through, since Google's own filter and the manager's phone call still follow.
 */
export abstract class PromptChecker {
  abstract check(entries: PromptCheckEntry[]): Promise<PromptCheckResult>;
}

/** The error a refused text gives: the web shows a message for `reason` at `questionId`. */
export function promptRejected(result: Extract<PromptCheckResult, { ok: false }>) {
  return new BadRequestException({
    code: 'prompt-rejected',
    reason: result.reason,
    questionId: result.questionId,
    message: 'The request is not a shirt design we can make',
  });
}
