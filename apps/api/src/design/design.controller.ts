import { createReadStream } from 'node:fs';
import {
  Body,
  Controller,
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
import { IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Public, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { CatalogPort } from '../integrations/catalog/catalog.port.js';
import { ChosenSpecsDto } from '../integrations/catalog/chosen-specs.dto.js';
import { DesignImagesService } from './design-images.service.js';
import { DesignSessionService } from './design-session.service.js';
import { DesignViewsService } from './design-views.service.js';
import { QUESTION_SETS } from './question-sets.js';
import { hasTemplateImage, templateCard, templateImagePath } from './templates.js';
import { TEMPLATES } from './templates.data.js';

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
}

class ChooseMainDto {
  @IsUUID()
  versionId!: string;
}

class AddExtraViewDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  description!: string;
}

@Controller('design')
export class DesignController {
  constructor(
    private readonly catalog: CatalogPort,
    private readonly sessions: DesignSessionService,
    private readonly images: DesignImagesService,
    private readonly views: DesignViewsService,
  ) {}

  @Get('products/:productId/questions')
  async questions(@Param('productId') productId: string) {
    const product = await this.catalog.getProduct(productId);
    if (!product) throw new NotFoundException();
    return QUESTION_SETS[product.shirtType];
  }

  /** The gallery, open to visitors like the catalog. */
  @Public()
  @Get('templates')
  templates(@Query() filter: TemplateFilterDto) {
    return TEMPLATES.filter(
      (t) =>
        (!filter.shirtType || t.shirtType === filter.shirtType) &&
        (!filter.occasion || t.occasions.includes(filter.occasion as never)),
    ).map(templateCard);
  }

  /** The web page shows it from another origin, so the resource policy allows that. */
  @Public()
  @Get('templates/:id/image')
  @Header('Content-Type', 'image/webp')
  @Header('Cache-Control', 'public, max-age=3600')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  templateImage(@Param('id') id: string) {
    if (!hasTemplateImage(id)) throw new NotFoundException();
    return new StreamableFile(createReadStream(templateImagePath(id)));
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
    return this.images.edit(user, id, body.versionId, body.request);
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
  ) {
    return this.views.generate(user, id, viewId);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/views/:viewId/regenerate')
  regenerateView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('viewId', ParseUUIDPipe) viewId: string,
  ) {
    return this.views.regenerate(user, id, viewId);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/views/:viewId/approve')
  @HttpCode(200)
  approveView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('viewId', ParseUUIDPipe) viewId: string,
  ) {
    return this.views.approve(user, id, viewId);
  }

  @Roles(Role.CUSTOMER)
  @Post('sessions/:id/views')
  addExtraView(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AddExtraViewDto,
  ) {
    return this.views.addExtra(user, id, body.description);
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
