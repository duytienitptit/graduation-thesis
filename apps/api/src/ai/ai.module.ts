import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FilesModule } from '../integrations/files/files.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { TemplatesModule } from '../design/templates.module.js';
import { IMAGE_QUEUE, ImageJobsService } from './image-jobs.service.js';
import { ImageProvider } from './image-provider.js';
import { ImageProcessor } from './image.processor.js';
import { NanoBananaProvider } from './nano-banana.provider.js';
import { GeminiPromptChecker } from './gemini-prompt-checker.js';
import { PromptChecker } from './prompt-checker.js';

export function createImageProvider(config: ConfigService): ImageProvider {
  return new NanoBananaProvider(
    config.get<string>('GEMINI_API_KEY') ?? '',
    config.get<string>('IMAGE_MODEL') || undefined,
    config.get<string>('IMAGE_BACKUP_MODEL') || undefined,
  );
}

export function createPromptChecker(config: ConfigService): PromptChecker {
  return new GeminiPromptChecker(
    config.get<string>('GEMINI_API_KEY') ?? '',
    config.get<string>('PROMPT_CHECK_MODEL') || undefined,
  );
}

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = new URL(config.getOrThrow<string>('REDIS_URL'));
        return {
          connection: { host: url.hostname, port: Number(url.port || 6379) },
          // Tests use their own prefix so a running dev worker never takes their jobs.
          prefix: config.get<string>('QUEUE_PREFIX') ?? 'bull',
        };
      },
    }),
    BullModule.registerQueue({ name: IMAGE_QUEUE }),
    FilesModule,
    RealtimeModule,
    TemplatesModule,
  ],
  providers: [
    { provide: ImageProvider, inject: [ConfigService], useFactory: createImageProvider },
    { provide: PromptChecker, inject: [ConfigService], useFactory: createPromptChecker },
    ImageJobsService,
    ImageProcessor,
  ],
  exports: [ImageJobsService, PromptChecker],
})
export class AiModule {}
