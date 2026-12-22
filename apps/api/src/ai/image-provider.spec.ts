import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { createImageProvider } from './ai.module.js';
import { ImageProviderError } from './image-provider.js';
import { NANO_BANANA_2_LITE, NANO_BANANA_3, NanoBananaProvider } from './nano-banana.provider.js';

const SECRET = 'test-secret-key';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const imageBody = {
  candidates: [
    {
      content: {
        parts: [
          { text: 'here you go' },
          { inlineData: { mimeType: 'image/png', data: Buffer.from('pixels').toString('base64') } },
        ],
      },
    },
  ],
};

describe('NanoBananaProvider', () => {
  const provider = new NanoBananaProvider(SECRET);
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  const generate = () => provider.generate({ prompt: 'a shirt', images: [] });

  it('sends the prompt and reference images, with the key only in a header', async () => {
    fetchMock.mockResolvedValue(json(200, imageBody));
    await provider.generate({
      prompt: 'a shirt',
      images: [{ mimeType: 'image/jpeg', data: Buffer.from('logo') }],
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`${NANO_BANANA_3}:generateContent`);
    expect(url).not.toContain(SECRET);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(SECRET);

    const parts = JSON.parse(init.body as string).contents[0].parts;
    expect(parts[0]).toEqual({ text: 'a shirt' });
    expect(parts[1].inline_data).toEqual({
      mime_type: 'image/jpeg',
      data: Buffer.from('logo').toString('base64'),
    });
  });

  it('sends a masked edit as base image and mask, always to Nano Banana 3', async () => {
    fetchMock.mockImplementation(async () => json(200, imageBody));
    const lite = new NanoBananaProvider(SECRET, NANO_BANANA_2_LITE);
    for (const attempt of [0, 1, 2]) {
      const result = await lite.generate({
        prompt: 'take off the number',
        images: [
          { mimeType: 'image/jpeg', data: Buffer.from('shirt') },
          { mimeType: 'image/png', data: Buffer.from('logo') },
        ],
        mask: { mimeType: 'image/png', data: Buffer.from('mask') },
        attempt,
      });
      expect(result.model).toBe(NANO_BANANA_3);
    }

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`v1beta/models/${NANO_BANANA_3}:generateContent`);
    const body = JSON.parse(init.body as string);
    const parts = body.contents[0].parts;
    expect(parts.map((part: { imageMetadata?: object }) => part.imageMetadata)).toEqual([
      { referenceType: 'BASE_IMAGE' },
      { referenceType: 'MASK' },
      undefined,
      undefined,
    ]);
    expect(parts[1].inline_data.data).toBe(Buffer.from('mask').toString('base64'));
    expect(parts[3]).toEqual({ text: 'take off the number' });
    // The result keeps the shape of the image that is edited.
    expect(body.generationConfig.imageConfig).toBeUndefined();
  });

  it("skips a draft image from the model's thinking", async () => {
    const image = (text: string) => ({
      mimeType: 'image/png',
      data: Buffer.from(text).toString('base64'),
    });
    fetchMock.mockResolvedValue(
      json(200, {
        candidates: [
          {
            content: {
              parts: [
                { thought: true, inlineData: image('draft') },
                { inlineData: image('final') },
              ],
            },
          },
        ],
      }),
    );
    expect((await generate()).image.data.toString()).toBe('final');
  });

  it.each([
    ['the default model', new NanoBananaProvider(SECRET), NANO_BANANA_3, NANO_BANANA_2_LITE],
    [
      'the lite model',
      new NanoBananaProvider(SECRET, NANO_BANANA_2_LITE),
      NANO_BANANA_2_LITE,
      NANO_BANANA_3,
    ],
    ['a chosen backup', new NanoBananaProvider(SECRET, 'main', 'spare'), 'main', 'spare'],
  ])('with %s, tries main, backup, main', async (_name, tested, main, backup) => {
    fetchMock.mockImplementation(async () => json(200, imageBody));
    const models: string[] = [];
    for (const attempt of [0, 1, 2]) {
      const result = await tested.generate({ prompt: 'x', images: [], attempt });
      expect(fetchMock.mock.calls.at(-1)![0]).toContain(`/${result.model}:generateContent`);
      models.push(result.model);
    }
    expect(models).toEqual([main, backup, main]);
  });

  it('returns the image, model and cost', async () => {
    fetchMock.mockResolvedValue(json(200, imageBody));
    const result = await generate();
    expect(result.image.data.toString()).toBe('pixels');
    expect(result.image.mimeType).toBe('image/png');
    expect(result.model).toBe(NANO_BANANA_3);
    expect(result.costUsd).toBeGreaterThan(0);
  });

  it.each([
    [404, true],
    [429, true],
    [500, true],
    [503, true],
    [400, false],
    [403, false],
  ])('treats HTTP %i as retryable: %s', async (status, retryable) => {
    fetchMock.mockResolvedValue(json(status, { error: { message: `bad key ${SECRET}` } }));
    const error = (await generate().catch((e) => e)) as ImageProviderError;
    expect(error).toBeInstanceOf(ImageProviderError);
    expect(error.retryable).toBe(retryable);
    expect(error.message).not.toContain(SECRET);
  });

  it("names Google's status, and does not retry a reached spend cap", async () => {
    fetchMock.mockResolvedValue(
      json(429, {
        error: { status: 'RESOURCE_EXHAUSTED', message: 'Too many requests, try later' },
      }),
    );
    const limited = (await generate().catch((e) => e)) as ImageProviderError;
    expect(limited.message).toBe('Image API returned 429 (RESOURCE_EXHAUSTED)');
    expect(limited.retryable).toBe(true);

    fetchMock.mockResolvedValue(
      json(429, {
        error: {
          status: 'RESOURCE_EXHAUSTED',
          message: 'Your project has exceeded its monthly spending cap.',
        },
      }),
    );
    const capped = (await generate().catch((e) => e)) as ImageProviderError;
    expect(capped.message).toBe('Image API returned 429 (monthly spend cap reached)');
    expect(capped.retryable).toBe(false);
  });

  it('gives up on a try after 45 seconds, and lets the next one start', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    const error = (await generate().catch((e) => e)) as ImageProviderError;
    expect(timeout).toHaveBeenCalledWith(45_000);
    expect(error.message).toContain('TIMEOUT');
    expect(error.retryable).toBe(true);
    timeout.mockRestore();
  });

  it('retries a network failure', async () => {
    fetchMock.mockRejectedValue(new Error('socket hang up'));
    const error = (await generate().catch((e) => e)) as ImageProviderError;
    expect(error.retryable).toBe(true);
  });

  it('names the reason of a blocked request, and retries it', async () => {
    fetchMock.mockResolvedValue(json(200, { promptFeedback: { blockReason: 'SAFETY' } }));
    const error = (await generate().catch((e) => e)) as ImageProviderError;
    expect(error.message).toContain('SAFETY');
    expect(error.retryable).toBe(true);
  });

  it('reports a reply with no image', async () => {
    fetchMock.mockResolvedValue(
      json(200, { candidates: [{ content: { parts: [{ text: 'no' }] }, finishReason: 'STOP' }] }),
    );
    const error = (await generate().catch((e) => e)) as ImageProviderError;
    expect(error.message).toContain('STOP');
    expect(error.retryable).toBe(true);
  });
});

describe('createImageProvider', () => {
  it('calls Google with the key and model from the settings', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(json(200, imageBody));
    const settings: Record<string, string> = {
      GEMINI_API_KEY: SECRET,
      IMAGE_MODEL: 'some-model',
      IMAGE_BACKUP_MODEL: 'spare',
    };
    const config = { get: (name: string) => settings[name] } as unknown as ConfigService;
    const result = await createImageProvider(config).generate({ prompt: 'x', images: [] });
    expect(result.model).toBe('some-model');
    expect(fetchMock.mock.calls[0][0]).toContain('some-model:generateContent');

    fetchMock.mockResolvedValue(json(200, imageBody));
    const second = await createImageProvider(config).generate({
      prompt: 'x',
      images: [],
      attempt: 1,
    });
    expect(second.model).toBe('spare');
    fetchMock.mockRestore();
  });

  it('starts without a key, and then fails each image without calling Google', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch');
    const config = { get: () => undefined } as unknown as ConfigService;
    const provider = createImageProvider(config);
    const error = (await provider
      .generate({ prompt: 'x', images: [] })
      .catch((e) => e)) as ImageProviderError;
    expect(error.message).toBe('GEMINI_API_KEY is not set');
    expect(error.retryable).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockRestore();
  });
});
