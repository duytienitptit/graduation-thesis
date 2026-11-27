import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { DesignersAdminService } from './designers-admin.service.js';

class DesignerStateDto {
  @IsIn(['FREE', 'PAUSED'])
  state!: 'FREE' | 'PAUSED';
}

@Roles(Role.ADMIN)
@Controller('admin/designers')
export class DesignersAdminController {
  constructor(private readonly designers: DesignersAdminService) {}

  @Get()
  list() {
    return this.designers.list();
  }

  /** By the designer's user id, as the admin's account list shows it. */
  @Patch(':userId/state')
  setState(
    @CurrentUser() admin: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: DesignerStateDto,
  ) {
    return this.designers.setState(admin, userId, body.state);
  }
}
