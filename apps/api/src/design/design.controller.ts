import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Public, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { ChosenSpecsDto } from '../integrations/catalog/chosen-specs.dto.js';
import { DesignImagesService } from './design-images.service.js';
import { DesignSessionService } from './design-session.service.js';
import { DesignViewsService } from './design-views.service.js';
import { TemplatesService } from './templates.service.js';
import { MAX_ROSTER } from './roster.js';

class StartDraftDto {
  @IsString() productId!: string;
  /** Left out when a team template gives the colour. */
  @IsOptional() @IsString() colourId?: string;
  @IsOptional() @IsString() @MaxLength(80) templateId?: string;
}
class RosterDto {
  /** One row per shirt; the service checks each row. */
  @IsArray() @ArrayMaxSize(MAX_ROSTER) members!: unknown[];
}

class CreateSessionDto extends ChosenSpecsDto {
  /** The gallery template the customer picked; without it the question page asks. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  templateId?: string;
}

class TemplateFilterDto {
  @IsOptional()
  @IsIn(['PRINTED', 'FOOTBALL', 'VOLLEYBALL'])
  shirtType?: 'PRINTED' | 'FOOTBALL' | 'VOLLEYBALL';

  @IsOptional()
  @IsIn(['class', 'team', 'company', 'event', 'friends', 'family'])
  occasion?: string;
}

class SaveAnswersDto {
  @IsObject()
  answers!: Record<string, unknown>;
}

class EditImageDto {
  @IsUUID()
  versionId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  request!: string;

  /** The box to change (`EditRegion`); the service checks it. */
  @IsOptional()
  @IsObject()
  region?: Record<string, unknown>;
}

class RedrawTextDto {
  @IsUUID()
  versionId!: string;
}

class GenerateViewDto {
  /** For the back: the answers to its questions (`atBack` in the question sets). */
  @IsOptional()
  @IsObject()
  back?: Record<string, unknown>;
}

class RegenerateViewDto extends GenerateViewDto {
  /** What to change on this view; empty draws the view again from the front. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** The view's image to go on from; left out, its current one. */
  @IsOptional()
  @IsUUID()
  versionId?: string;

  /** The box to change (`EditRegion`), only with a note; the service checks it. */
  @IsOptional()
  @IsObject()
  region?: Record<string, unknown>;
}

class ApproveViewDto {
  /** The view's image to approve; left out, its current one. */
  @IsOptional()
  @IsUUID()
  versionId?: string;
}

class ChooseMainDto {
  @IsUUID()
  versionId!: string;
}

@Controller('design')
export class DesignController {
  constructor(
    private readonly sessions: DesignSessionService,
    private readonly images: DesignImagesService,
    private readonly views: DesignViewsService,
    private readonly templateStore: TemplatesService,
  ) {}

  /** The gallery, open to visitors like the catalog. */
  @Public()
  @Get('templates')
  templates(@Query() filter: TemplateFilterDto) {
    return this.templateStore.gallery(filter);
  }

  /** The web page shows it from another origin, so the resource policy allows that. */
  @Public()
  @Get('templates/:id/image')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'public, max-age=3600')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async templateImage(@Param('id') id: string) {
    // Hidden templates keep their image, since drafts made from them still show it.
    const template = await this.templateStore.find(id);
    if (!template || !this.templateStore.hasImage(template)) throw new NotFoundException();
    return new StreamableFile((await this.templateStore.readImage(template)).data);
  }

  /** The back of a team kit, when it has a picture of its own. */
  @Public()
  @Get('templates/:id/back-image')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'public, max-age=3600')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async templateBackImage(@Param('id') id: string) {
    const template = await this.templateStore.find(id);
    if (!template || !this.templateStore.hasBackImage(template)) throw new NotFoundException();
    return new StreamableFile((await this.templateStore.readBackImage(template)).data);
  }

  /** The customer's AI turns today, so a page can say they are too few before it makes a design. */
  @Roles(Role.CUSTOMER)
  @Get('usage')
  usage(@CurrentUser() user: AuthUser) {
    return this.images.usage(user.id);
  }

  /** A studio draft for any shirt type; size and quantity come in step 2. */
  @Roles(Role.CUSTOMER)
  @Post('kits')
  startDraft(@CurrentUser() user: AuthUser, @Body() body: StartDraftDto) {
    return this.sessions.startDraft(user, body.productId, body.colourId, body.templateId);
  }

  @Roles(Role.CUSTOMER)
  @Put('sessions/:id/roster')
  saveRoster(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RosterDto,
  ) {
    return this.sessions.saveRoster(user, id, body.members);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions')
  createSession(@CurrentUser() user: AuthUser, @Body() body: CreateSessionDto) {
    const { templateId, ...specs } = body;
    return this.sessions.create(user, specs, templateId);
  }

  @Roles(Role.CUSTOMER)
  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.sessions.listOwn(user);
  }

  @Roles(Role.CUSTOMER)
  @Delete('sessions/:id')
  @HttpCode(204)
  hideSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessions.hide(user, id);
  }

  @Get('sessions/:id')
  getSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessions.get(user, id);
  }

  @Roles(Role.CUSTOMER)
  @Put('sessions/:id/answers')
  saveAnswers(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveAnswersDto,
  ) {
    return this.sessions.saveAnswers(user, id, body.answers);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/answers/submit')
  @HttpCode(200)
  submitAnswers(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessions.submitAnswers(user, id);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/images')
  createImage(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.images.createFirst(user, id);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/edits')
  editImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: EditImageDto,
  ) {
    return this.images.edit(user, id, body.versionId, body.request, body.region);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/text-redraws')
  redrawText(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RedrawTextDto,
  ) {
    return this.images.redrawText(user, id, body.versionId);
  }

  @Get('sessions/:id/workspace')
  workspace(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.images.workspace(user, id);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/main-image')
  chooseMain(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChooseMainDto,
  ) {
    return this.views.chooseMain(user, id, body.versionId);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/views/:viewId/generate')
  generateView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('viewId', ParseUUIDPipe) viewId: string,
    @Body() body: GenerateViewDto,
  ) {
    return this.views.generate(user, id, viewId, body?.back);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/views/:viewId/regenerate')
  regenerateView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('viewId', ParseUUIDPipe) viewId: string,
    @Body() body: RegenerateViewDto,
  ) {
    return this.views.regenerate(user, id, viewId, body);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/views/:viewId/approve')
  @HttpCode(200)
  approveView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('viewId', ParseUUIDPipe) viewId: string,
    @Body() body: ApproveViewDto,
  ) {
    return this.views.approve(user, id, viewId, body?.versionId);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/lock')
  lock(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.lock(user, id);
  }

  @Get('locked-products/:id')
  lockedProduct(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.views.getLocked(user, id);
  }
}
