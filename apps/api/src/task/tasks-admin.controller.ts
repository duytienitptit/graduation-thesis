import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { Page } from '../common/paging.js';
import { trimmed } from '../common/transforms.js';
import { Role, TaskStatus } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { TasksAdminService } from './tasks-admin.service.js';

class TaskFilterDto {
  @IsOptional()
  @IsIn(['WAITING', 'ASSIGNED', 'DONE', 'CANCELLED', 'CLOSED'])
  status?: TaskStatus;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  slow?: boolean;
}

class ReasonDto {
  @Transform(trimmed)
  @IsString()
  @Length(3, 1000)
  reason!: string;
}

@Roles(Role.ADMIN)
@Controller('admin/tasks')
export class TasksAdminController {
  constructor(private readonly tasks: TasksAdminService) {}

  /** `?status=`, `?slow=true` and `?page=`. */
  @Get()
  list(@Query() filter: TaskFilterDto, @Page() page: number) {
    return this.tasks.list(filter, page);
  }

  @Post(':id/requeue')
  @HttpCode(200)
  requeue(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReasonDto,
  ) {
    return this.tasks.requeue(admin, id, body.reason);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReasonDto,
  ) {
    return this.tasks.cancel(admin, id, body.reason);
  }
}
