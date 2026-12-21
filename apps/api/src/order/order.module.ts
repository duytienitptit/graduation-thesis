import { Module } from '@nestjs/common';
import { DiscountsController } from './discounts.controller.js';
import { DiscountsService } from './discounts.service.js';
import { DesignModule } from '../design/design.module.js';
import { CatalogModule } from '../integrations/catalog/catalog.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { DepositsController } from './deposits.controller.js';
import { DepositsService } from './deposits.service.js';
import { SepayGateway } from './sepay.gateway.js';
import { MomoGateway } from './momo.gateway.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { FilesModule } from '../integrations/files/files.module.js';
import { MailModule } from '../integrations/mail/mail.module.js';
import { OrderEmailService } from './order-email.service.js';

@Module({
  imports: [CatalogModule, DesignModule, FilesModule, MailModule, RealtimeModule],
  controllers: [OrdersController, DepositsController, DiscountsController],
  providers: [
    OrdersService,
    OrderEmailService,
    DepositsService,
    MomoGateway,
    SepayGateway,
    DiscountsService,
  ],
})
export class OrderModule {}
