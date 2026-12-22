import {
  ImageInput,
  ImageProvider,
  ImageProviderError,
  ImageRequest,
  ImageResult,
} from './image-provider.js';

export const NANO_BANANA_3 = 'gemini-nano-banana-3';
export const NANO_BANANA_2 = 'gemini-3.1-flash-image';
export const NANO_BANANA_2_LITE = 'gemini-3.1-flash-lite-image';

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
// Images take 4 to 15 seconds; a try that hangs gives way to the other model.
const TIMEOUT_MS = 45_000;
// Google's own example of a masked edit waits up to 300 seconds.
const MASK_TIMEOUT_MS = 120_000;
// Google's price list per 1K image, read on 2026-12-22. Input and thinking tokens are not counted.
const COST_PER_IMAGE_USD: Record<string, number> = {
  [NANO_BANANA_3]: 0.0336,
  [NANO_BANANA_2]: 0.067,
  'gemini-2.5-flash-image': 0.039,
  [NANO_BANANA_2_LITE]: 0.0336,
};

interface GeminiPart {
  inlineData?: { mimeType: string; data: string };
  /** A draft from the model's thinking, not the answer. */
  thought?: boolean;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/**
 * Google's Nano Banana 3. Tries go main, backup, main: one model being overloaded or gone does
 * not stop the job, and neither does a wrong backup. Both models share the key, so a bad key,
 * a reached spend cap or all of Google being down still fails. The key goes in a header, so it
 * never appears in a URL or a log. A masked edit always goes to Nano Banana 3, the only model
 * that takes a mask, so it has no backup.
 */
export class NanoBananaProvider extends ImageProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model = NANO_BANANA_3,
    private readonly backupModel = model === NANO_BANANA_2_LITE
      ? NANO_BANANA_3
      : NANO_BANANA_2_LITE,
  ) {
    super();
  }

  async generate(request: ImageRequest): Promise<ImageResult> {
    // The rest of the site works without a key, so only the image fails.
    if (!this.apiKey) throw new ImageProviderError('GEMINI_API_KEY is not set', false);
    const model = request.mask
      ? NANO_BANANA_3
      : (request.attempt ?? 0) % 2 === 1
        ? this.backupModel
        : this.model;
    const body = await this.call(model, request);
    const image = this.extractImage(body);
    return {
      image,
      model,
      costUsd: COST_PER_IMAGE_USD[model] ?? COST_PER_IMAGE_USD[NANO_BANANA_2],
    };
  }

  private async call(model: string, { prompt, images, mask }: ImageRequest) {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/${model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(mask ? MASK_TIMEOUT_MS : TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: mask
                ? [
                    { ...imagePart(images[0]), imageMetadata: { referenceType: 'BASE_IMAGE' } },
                    { ...imagePart(mask), imageMetadata: { referenceType: 'MASK' } },
                    ...images.slice(1).map(imagePart),
                    { text: prompt },
                  ]
                : [{ text: prompt }, ...images.map(imagePart)],
            },
          ],
          generationConfig: {
            responseModalities: ['IMAGE'],
            // A masked edit keeps the shape of the image it changes.
            ...(mask ? {} : { imageConfig: { aspectRatio: '1:1' } }),
          },
        }),
      });
    } catch (error) {
      const cause = error instanceof Error ? error.cause : undefined;
      const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
      const reason = error instanceof Error && error.name === 'TimeoutError' ? 'TIMEOUT' : code;
      const suffix =
        typeof reason === 'string' && /^[A-Z_0-9]{1,48}$/.test(reason) ? ` (${reason})` : '';
      throw new ImageProviderError('Image API could not be reached' + suffix, true);
    }

    if (!res.ok) {
      const detail = await errorDetail(res);
      // The project's monthly spend cap also answers 429, but waiting a few seconds will not lift it.
      const capped = res.status === 429 && /spend(ing)? cap/i.test(detail.message);
      // A rate limit or a server fault may pass, and a model that is gone (404) leaves the other
      // one; anything else will fail the same way again.
      const retryable = !capped && (res.status === 404 || res.status === 429 || res.status >= 500);
      // Only Google's status code goes in the message: its free text could echo the request.
      const reason = capped ? 'monthly spend cap reached' : detail.status;
      throw new ImageProviderError(
        `Image API returned ${res.status}${reason ? ` (${reason})` : ''}`,
        retryable,
      );
    }
    return (await res.json()) as GeminiResponse;
  }

  private extractImage(body: GeminiResponse): ImageInput {
    const candidate = body.candidates?.[0];
    const part = candidate?.content?.parts?.find(
      (candidatePart) => candidatePart.inlineData && !candidatePart.thought,
    );
    if (part?.inlineData) {
      return {
        mimeType: part.inlineData.mimeType,
        data: Buffer.from(part.inlineData.data, 'base64'),
      };
    }

    const reason = body.promptFeedback?.blockReason ?? candidate?.finishReason ?? 'unknown';
    // Google refuses harmless prompts at random and takes the same one a moment later, so a
    // refusal goes on to the next try, on the other model.
    throw new ImageProviderError(`Image API returned no image (${reason})`, true);
  }
}

const imagePart = (image: ImageInput) => ({
  inline_data: { mime_type: image.mimeType, data: image.data.toString('base64') },
});

/** Google's error status (such as RESOURCE_EXHAUSTED) and message, when the body has them. */
async function errorDetail(res: Response): Promise<{ status: string; message: string }> {
  try {
    const body = (await res.json()) as { error?: { status?: unknown; message?: unknown } };
    const status = typeof body.error?.status === 'string' ? body.error.status : '';
    const message = typeof body.error?.message === 'string' ? body.error.message : '';
    return { status: /^[A-Z_]{1,40}$/.test(status) ? status : '', message };
  } catch {
    return { status: '', message: '' };
  }
}
