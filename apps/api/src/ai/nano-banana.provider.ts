import {
  ImageInput,
  ImageProvider,
  ImageProviderError,
  ImageRequest,
  ImageResult,
} from './image-provider.js';

export const NANO_BANANA_2 = 'gemini-3.1-flash-image';

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 120_000;
// Third-party figures per 1K image. Check them against Google's price list.
const COST_PER_IMAGE_USD: Record<string, number> = {
  [NANO_BANANA_2]: 0.067,
  'gemini-2.5-flash-image': 0.039,
  'gemini-3.1-flash-lite-image': 0.034,
};

interface GeminiPart {
  inlineData?: { mimeType: string; data: string };
}

interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

/** Google's Nano Banana 2. The key goes in a header, so it never appears in a URL or a log. */
export class NanoBananaProvider extends ImageProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model = NANO_BANANA_2,
  ) {
    super();
  }

  async generate(request: ImageRequest): Promise<ImageResult> {
    const body = await this.call(request);
    const image = this.extractImage(body);
    return {
      image,
      model: this.model,
      costUsd: COST_PER_IMAGE_USD[this.model] ?? COST_PER_IMAGE_USD[NANO_BANANA_2],
    };
  }

  private async call({ prompt, images }: ImageRequest) {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/${this.model}:generateContent`, {
        method: 'POST',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                ...images.map((image) => ({
                  inline_data: {
                    mime_type: image.mimeType,
                    data: image.data.toString('base64'),
                  },
                })),
              ],
            },
          ],
          generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } },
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
      // A rate limit or a server fault may pass; anything else will fail the same way again.
      const retryable = !capped && (res.status === 429 || res.status >= 500);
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
    const part = candidate?.content?.parts?.find((candidatePart) => candidatePart.inlineData);
    if (part?.inlineData) {
      return {
        mimeType: part.inlineData.mimeType,
        data: Buffer.from(part.inlineData.data, 'base64'),
      };
    }

    const reason = body.promptFeedback?.blockReason ?? candidate?.finishReason ?? 'unknown';
    throw new ImageProviderError(`Image API returned no image (${reason})`, false);
  }
}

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
