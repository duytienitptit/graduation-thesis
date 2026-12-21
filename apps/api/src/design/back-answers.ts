import { BadRequestException } from '@nestjs/common';
import {
  AnswerError,
  Answers,
  missingRequired,
  replaceBackAnswers,
  typedAnswers,
} from './answers.js';
import type { SpecSnapshot } from './design-session.service.js';
import { QUESTION_SETS } from './question-sets.js';

interface SessionAnswers {
  specSnapshot: unknown;
  answers: unknown;
}

const setOf = (session: SessionAnswers) =>
  QUESTION_SETS[(session.specSnapshot as SpecSnapshot).product.shirtType];

export function invalidAnswers(errors: AnswerError[]) {
  return new BadRequestException({ message: 'Invalid answers', errors });
}

/**
 * The session's answers with the back ones replaced by what the customer just gave. The back is
 * asked after the front is chosen, or with a designer request, when the other answers are fixed.
 */
export function withBackAnswers(session: SessionAnswers, raw: Record<string, unknown>): Answers {
  const { answers, errors } = replaceBackAnswers(setOf(session), session.answers as Answers, raw);
  if (errors.length) throw invalidAnswers(errors);
  return answers;
}

/** Refuses to make a back nobody was asked about. */
export function assertBackAnswered(session: SessionAnswers) {
  const errors = missingRequired(setOf(session), session.answers as Answers, 'back');
  if (errors.length) throw invalidAnswers(errors);
}

/** What the customer typed about the back, for the prompt checker. */
export function typedBackAnswers(session: SessionAnswers, answers: Answers) {
  const set = setOf(session);
  const back = set.sections
    .flatMap((section) => section.questions)
    .filter((question) => question.atBack)
    .map((question) => question.id);
  return typedAnswers(set, answers).filter((entry) => back.includes(entry.id));
}
