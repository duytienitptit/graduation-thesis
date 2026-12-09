import { Module } from '@nestjs/common';
import { FilesModule } from '../integrations/files/files.module.js';
import { TemplatesAdminController } from './templates-admin.controller.js';
import { TemplatesService } from './templates.service.js';

/** Its own module, because the design pages, the image worker and the task brief all read templates. */
@Module({
  imports: [FilesModule],
  controllers: [TemplatesAdminController],
  providers: [TemplatesService],
  exports: [TemplatesService],
})
export class TemplatesModule {}
