import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { FilesModule } from '../integrations/files/files.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { DesignersAdminController } from './designers-admin.controller.js';
import { DesignersAdminService } from './designers-admin.service.js';
import { DesignersController } from './designers.controller.js';
import { TasksAdminController } from './tasks-admin.controller.js';
import { TasksAdminService } from './tasks-admin.service.js';
import { DesignersService } from './designers.service.js';
import { TaskAccessService } from './task-access.service.js';
import { TASK_CHECKS_PROVIDERS, TASK_CHECKS_QUEUE } from './task-checks-schedule.js';
import { TaskChecksService } from './task-checks.service.js';
import { TaskDetailsService } from './task-details.service.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';
import { TemplatesModule } from '../design/templates.module.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: TASK_CHECKS_QUEUE }),
    FilesModule,
    RealtimeModule,
    TemplatesModule,
  ],
  controllers: [
    DesignersController,
    DesignersAdminController,
    TasksController,
    TasksAdminController,
  ],
  providers: [
    DesignersAdminService,
    TasksAdminService,
    DesignersService,
    TaskAccessService,
    TaskChecksService,
    TaskDetailsService,
    TasksService,
    ...TASK_CHECKS_PROVIDERS,
  ],
  exports: [
    DesignersService,
    TaskAccessService,
    TaskChecksService,
    TasksService,
    BullModule,
  ],
})
export class TaskModule {}
