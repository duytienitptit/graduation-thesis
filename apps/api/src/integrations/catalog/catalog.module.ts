import { Module } from '@nestjs/common';
import { CatalogAdminController } from './catalog-admin.controller.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogPort } from './catalog.port.js';
import { PrismaCatalogService } from './prisma-catalog.service.js';

@Module({
  controllers: [CatalogController, CatalogAdminController],
  providers: [PrismaCatalogService, { provide: CatalogPort, useExisting: PrismaCatalogService }],
  exports: [CatalogPort],
})
export class CatalogModule {}
