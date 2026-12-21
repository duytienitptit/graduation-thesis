import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
import { Page } from '../common/paging.js';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { CreateUserDto, ResetPasswordDto, UpdateUserDto, UserSearchDto } from './admin.dto.js';
import { StatsService } from './stats.service.js';

class DayRangeDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}

@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly reports: AdminReportsService,
    private readonly figures: StatsService,
  ) {}

  @Get('stats')
  stats() {
    return this.reports.stats();
  }

  /** Per designer, for `?from=&to=` Vietnam days (YYYY-MM-DD); the last 30 days by default. */
  @Get('stats/designers')
  designerStats(@Query() range: DayRangeDto) {
    return this.figures.designers(range);
  }

  /** Per Vietnam day: tasks, AI images with their cost, and orders. */
  @Get('stats/daily')
  dailyStats(@Query() range: DayRangeDto) {
    return this.figures.daily(range);
  }

  @Get('users')
  listUsers(@Page() page: number, @Query() search: UserSearchDto) {
    return this.users.list(page, search.q);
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

  /** A temporary password, for someone who cannot open the reset email. */
  @Post('users/:id/password')
  @HttpCode(200)
  resetPassword(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResetPasswordDto,
  ) {
    return this.users.resetPassword(admin, id, body.password);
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
