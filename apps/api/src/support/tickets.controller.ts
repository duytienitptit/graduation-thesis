import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Length } from 'class-validator';
import { Page } from '../common/paging.js';
import { trimmed } from '../common/transforms.js';
import { Role, TicketStatus } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { TicketsService } from './tickets.service.js';

class CreateTicketDto {
  @Transform(trimmed)
  @IsString()
  @Length(3, 150)
  subject!: string;

  @Transform(trimmed)
  @IsString()
  @Length(5, 5000)
  body!: string;
}

class AnswerTicketDto {
  @IsIn(['OPEN', 'RESOLVED'])
  status!: TicketStatus;

  @Transform(trimmed)
  @IsString()
  @Length(3, 5000)
  response!: string;
}

@Controller('tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Page() page: number) {
    return this.tickets.list(user, page);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateTicketDto) {
    return this.tickets.create(user, body.subject, body.body);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  answer(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AnswerTicketDto,
  ) {
    return this.tickets.answer(admin, id, body.status, body.response);
  }
}
