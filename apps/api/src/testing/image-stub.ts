import { ImageProvider, ImageRequest, ImageResult } from '../ai/image-provider.js';
import { PromptCheckEntry, PromptChecker, PromptCheckResult } from '../ai/prompt-checker.js';

/** A real 1x1 PNG. */
export const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Jest only: stands in for Google, so tests can script failures. The app always calls Google. */
export class StubImageProvider extends ImageProvider {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async generate(_request: ImageRequest): Promise<ImageResult> {
    return { image: { mimeType: 'image/png', data: TEST_PNG }, model: 'stub', costUsd: 0 };
  }
}

/** Jest only: lets every text through unless a test sets `next`; keeps what it was asked. */
export class StubPromptChecker extends PromptChecker {
  next: PromptCheckResult = { ok: true };
  calls: PromptCheckEntry[][] = [];

  async check(entries: PromptCheckEntry[]): Promise<PromptCheckResult> {
    this.calls.push(entries);
    const result = this.next;
    this.next = { ok: true };
    return result;
  }
}
