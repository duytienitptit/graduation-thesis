import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { MAX_TEMPLATE_UPLOAD } from './template-image.js';
import { NewTemplateDto, TemplateChangesDto, TemplateListDto } from './templates-admin.dto.js';
import { TemplatesService } from './templates.service.js';

/** The part of multer's file this controller reads. */
interface UploadedImage {
  buffer: Buffer;
}

/** A new template's pictures: the front, and a team kit's back. */
const images = () =>
  FileFieldsInterceptor(
    [
      { name: 'image', maxCount: 1 },
      { name: 'backImage', maxCount: 1 },
    ],
    { limits: { fileSize: MAX_TEMPLATE_UPLOAD, files: 2 } },
  );

/** The picture arrives in memory; the API converts it to WebP before anything is stored. */
const image = () =>
  FileInterceptor('image', { limits: { fileSize: MAX_TEMPLATE_UPLOAD, files: 1 } });

/**
 * Gallery templates for managers. There is no delete: hiding a template (`active: false`) takes it
 * out of the gallery, while drafts made from it keep working.
 */
@Roles(Role.ADMIN)
@Controller('admin/templates')
export class TemplatesAdminController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  list(@Query() filter: TemplateListDto) {
    return this.templates.listAll(filter);
  }

  /**
   * A form with the fields and the picture as `image` (PNG, JPEG or WebP, up to 10 MB). A team kit
   * may add its back as `backImage`.
   */
  @Post()
  @UseInterceptors(images())
  create(
    @CurrentUser() admin: AuthUser,
    @Body() body: NewTemplateDto,
    @UploadedFiles() files: { image?: UploadedImage[]; backImage?: UploadedImage[] } | undefined,
  ) {
    return this.templates.create(admin, body, {
      front: files?.image?.[0]?.buffer,
      back: files?.backImage?.[0]?.buffer,
    });
  }

  @Patch(':id')
  update(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @Body() body: TemplateChangesDto,
  ) {
    return this.templates.update(admin, id, body);
  }

  @Put(':id/image')
  @UseInterceptors(image())
  replaceImage(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.templates.replaceImage(admin, id, file?.buffer);
  }

  @Put(':id/back-image')
  @UseInterceptors(image())
  replaceBackImage(
    @CurrentUser() admin: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.templates.replaceImage(admin, id, file?.buffer, 'back');
  }
}
