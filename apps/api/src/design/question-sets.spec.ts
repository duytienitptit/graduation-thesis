import { describe, expect, it } from '@jest/globals';
import { Question, QuestionSet } from './question-set.types.js';
import { NO_TEMPLATE } from './templates.js';
import { QUESTION_SETS } from './question-sets.js';

const allQuestions = (set: QuestionSet) => set.sections.flatMap((section) => section.questions);
const ids = (set: QuestionSet) => allQuestions(set).map((question) => question.id);

describe.each(Object.entries(QUESTION_SETS))('%s question set', (_shirtType, set) => {
  it('has unique question ids', () => {
    expect(new Set(ids(set)).size).toBe(ids(set).length);
  });

  it('gives every choice question at least 2 options, with unique values', () => {
    for (const question of allQuestions(set)) {
      if (question.type !== 'choice') continue;
      const values = question.options.map((option) => option.value);
      expect(values.length).toBeGreaterThanOrEqual(2);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('only depends on an earlier choice or template question and a value it really has', () => {
    const seen: Question[] = [];
    for (const question of allQuestions(set)) {
      for (const rule of [question.visibleWhen, question.requiredWhen]) {
        if (!rule) continue;
        const parent = seen.find((candidate) => candidate.id === rule.questionId);
        expect(['choice', 'template']).toContain(parent?.type);
        if (parent?.type === 'choice') {
          expect(parent.options.map((option) => option.value)).toContain(rule.equals);
        }
        if (parent?.type === 'template') expect(rule.equals).toBe(NO_TEMPLATE);
      }
      seen.push(question);
    }
  });

  it('starts with the template question', () => {
    expect(set.sections[0].questions[0].type).toBe('template');
  });

  it('never asks what the product step already chose', () => {
    expect(ids(set)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/^(material|shirt_colour|size|quantity)$/)]),
    );
  });

  it('includes the common questions', () => {
    expect(ids(set)).toEqual(
      expect.arrayContaining(['template', 'occasion', 'style', 'accent_colours']),
    );
    expect(ids(set)).not.toEqual(expect.arrayContaining(['colours_include']));
    expect(ids(set)).toEqual(
      expect.arrayContaining(['has_text', 'text_content', 'unwanted', 'notes']),
    );
  });
});

describe('question sets per shirt type', () => {
  it('asks what the design lists for each type', () => {
    expect(ids(QUESTION_SETS.PRINTED)).toEqual(
      expect.arrayContaining([
        'main_image',
        'image_style',
        'print_placement',
        'back_print',
        'reference_upload',
      ]),
    );
    expect(ids(QUESTION_SETS.FOOTBALL)).toEqual(
      expect.arrayContaining([
        'team_name',
        'pattern',
        'collar',
        'has_logo',
        'logo_upload',
        'sample_name',
        'sample_number',
        'sponsor',
      ]),
    );
    expect(ids(QUESTION_SETS.VOLLEYBALL)).toEqual(
      expect.arrayContaining([
        'team_name',
        'sleeve',
        'pattern',
        'has_logo',
        'logo_upload',
        'number_position',
        'sample_name',
        'sample_number',
        'libero',
      ]),
    );
  });
});

describe('print size questions', () => {
  it.each(['FOOTBALL', 'VOLLEYBALL'] as const)(
    '%s offers optional logo and team name sizes from the shared sizes',
    (type) => {
      for (const id of ['logo_size', 'team_name_size']) {
        const question = allQuestions(QUESTION_SETS[type]).find((q) => q.id === id);
        expect(question).toMatchObject({ type: 'choice', required: false });
        expect(question?.type === 'choice' && question.options.map((o) => o.value)).toEqual([
          'small',
          'medium',
          'large',
        ]);
      }
    },
  );
});
