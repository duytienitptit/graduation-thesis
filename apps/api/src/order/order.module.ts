import { Module } from '@nestjs/common';
import { DesignModule } from '../design/design.module.js';
import { CatalogModule } from '../integrations/catalog/catalog.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [CatalogModule, DesignModule, RealtimeModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrderModule {}
