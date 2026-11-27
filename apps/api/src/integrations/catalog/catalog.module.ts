import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller.js';
import { CatalogPort } from './catalog.port.js';
import { PrismaCatalogService } from './prisma-catalog.service.js';

@Module({
  controllers: [CatalogController],
  providers: [{ provide: CatalogPort, useClass: PrismaCatalogService }],
  exports: [CatalogPort],
})
export class CatalogModule {}
