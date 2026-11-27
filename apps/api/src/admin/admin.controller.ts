import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Page } from '../common/paging.js';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { CreateUserDto, UpdateUserDto } from './admin.dto.js';

@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly reports: AdminReportsService,
  ) {}

  @Get('stats')
  stats() {
    return this.reports.stats();
  }

  @Get('users')
  listUsers(@Page() page: number) {
    return this.users.list(page);
  }

  @Post('users')
  createUser(@CurrentUser() admin: AuthUser, @Body() body: CreateUserDto) {
    return this.users.create(admin, body);
  }

  @Patch('users/:id')
  updateUser(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserDto,
  ) {
    return this.users.update(admin, id, body);
  }

  @Get('ai-jobs')
  aiJobs(@Page() page: number) {
    return this.reports.aiJobs(page);
  }

  @Get('logs')
  auditLog(@Page() page: number) {
    return this.reports.auditLog(page);
  }
}
