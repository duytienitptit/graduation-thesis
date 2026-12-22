import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Query,
  Post,
} from '@nestjs/common';
import { IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Role, TaskStatus } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { DesignersService } from './designers.service.js';
import { TaskDetailsService } from './task-details.service.js';
import { TasksService } from './tasks.service.js';

class RequirementDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  requirement!: string;

  /** What the back prints, when the designer makes the back. */
  @IsOptional()
  @IsObject()
  back?: Record<string, unknown>;
}

class ViewRequestDto extends RequirementDto {
  @IsOptional()
  @IsUUID()
  expectedVersionId?: string | null;

  /** The view's image the designer starts from, when the customer picked an earlier one. */
  @IsOptional()
  @IsUUID()
  versionId?: string;
}

class FirstReplyDto {
  @IsString()
  @MaxLength(2000)
  text!: string;
}

class CloseTaskDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  reason!: string;
}

class CreateTaskDto extends RequirementDto {
  /** Left out only while the design has no AI image. */
  @IsOptional()
  @IsUUID()
  versionId?: string;
}

@Controller()
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly designers: DesignersService,
    private readonly details: TaskDetailsService,
  ) {}

  @Roles(Role.CUSTOMER)
  @Post('design/sessions/:id/views/:viewId/tasks')
  createForView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('viewId', ParseUUIDPipe) viewId: string,
    @Body() body: ViewRequestDto,
  ) {
    return this.tasks.createForView(user, id, viewId, body);
  }

  @Roles(Role.CUSTOMER)
  @Post('tasks/:id/cancel')
  @HttpCode(204)
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.tasks.cancel(user, id);
  }

  @Roles(Role.DESIGNER)
  @Post('tasks/:id/close')
  @HttpCode(204)
  close(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CloseTaskDto,
  ) {
    return this.tasks.close(user, id, body.reason);
  }

  @Roles(Role.CUSTOMER)
  @Get('messages/inbox')
  inbox(@CurrentUser() user: AuthUser) {
    return this.details.listForCustomer(user);
  }

  @Roles(Role.CUSTOMER)
  @Delete('messages/inbox/:id')
  @HttpCode(204)
  removeFromInbox(
    @CurrentUser() customer: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('status', new ParseEnumPipe(TaskStatus)) status: TaskStatus,
  ) {
    return this.tasks.removeFromInbox(customer, id, status);
  }

  @Get('tasks/:id')
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.details.detail(user, id);
  }

  @Roles(Role.CUSTOMER)
  @Post('design/sessions/:id/tasks')
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateTaskDto,
  ) {
    return this.tasks.create(user, id, body.versionId, body);
  }

  /** Only a real first reply can take a conversation from the inbox. */
  @Roles(Role.DESIGNER)
  @Post('tasks/:id/take')
  @HttpCode(200)
  async take(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: FirstReplyDto,
  ) {
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 2000)
      throw new BadRequestException('Tin nhắn phải có từ 1 đến 2000 ký tự.');
    const designer = await this.designers.getByUser(user.id);
    const result = await this.tasks.claim(designer.id, id, text);
    if (!result.ok) throw new ConflictException({ code: result.reason });
    return result;
  }
}
