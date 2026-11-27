import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminController } from './admin.controller.js';
import { StatsService } from './stats.service.js';

/** Person 1's admin: accounts, dashboard figures, AI jobs and the audit log. */
@Module({
  imports: [RealtimeModule],
  controllers: [AdminController],
  providers: [AdminUsersService, AdminReportsService, StatsService],
})
export class AdminModule {}
