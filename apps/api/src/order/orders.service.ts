import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { pageArgs } from '../common/paging.js';
import type { SpecSnapshot } from '../design/design-session.service.js';
import { DesignViewsService } from '../design/design-views.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { Order, OrderEvent } from '../generated/prisma/client.js';
import { OrderStatus, Role } from '../generated/prisma/enums.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { CatalogPort } from '../integrations/catalog/catalog.port.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import {
  CreateOrderDto,
  OrderAction,
  OrderActionDto,
  OrderReplyDto,
  WorkshopOrdersQuery,
  WORKSHOP_STATUSES,
} from './order.dto.js';
import {
  ACTION_FROM,
  actionRole,
  CONFIRM_WINDOW_MS,
  CUSTOMER_REPLY_FROM,
  customerCheck,
  depositBreakdown,
  WORKSHOP_ACTIONS as SHARED_WORKSHOP_ACTIONS,
} from '@shirt-design/shared';
import { OrderEmailService } from './order-email.service.js';
import { adminQuote, OrderSnapshot, printSpecs } from './order-snapshot.js';

export const ORDER_EVENT = 'order.changed';

/** What production may see. */
const HANDED: OrderStatus[] = [...WORKSHOP_STATUSES];
const WORKSHOP_ACTIONS: readonly OrderAction[] = SHARED_WORKSHOP_ACTIONS;

type OrderWithCustomer = Order & { customer: { id: string; name: string; email: string } };
type EventWithActor = OrderEvent & { actor: { name: string; role: Role } };

/** Person 1's orders: the customer orders a locked product, an admin phones, production prints. */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogPort,
    private readonly views: DesignViewsService,
    private readonly realtime: RealtimeGateway,
    private readonly clock: Clock,
    private readonly files: FilesPort,
    private readonly emails: OrderEmailService,
  ) {}

  async create(customer: AuthUser, body: CreateOrderDto) {
    const locked = await this.prisma.lockedProduct.findUnique({
      where: { id: body.lockedProductId },
      include: { session: true, order: true },
    });
    if (!locked) throw new NotFoundException();
    if (locked.session.customerId !== customer.id) throw new ForbiddenException();
    if (locked.order) throw new ConflictException({ code: 'order-exists' });

    const payment = await this.prisma.depositPayment.findFirst({
      where: { lockedProductId: locked.id, customerId: customer.id, status: 'PAID' },
      orderBy: { paidAt: 'asc' },
    });
    if (!payment || !payment.paidAt || !payment.transId)
      throw new ConflictException({ code: 'deposit-required' });
    const snapshot = payment.snapshot as unknown as OrderSnapshot;
    if (
      !snapshot.quote ||
      payment.total !== snapshot.quote.total ||
      depositBreakdown(snapshot.quote.total).deposit !== payment.amount
    )
      throw new ConflictException({ code: 'deposit-amount-mismatch' });
    const json = snapshot as unknown as Prisma.InputJsonObject;
    let order: OrderWithCustomer;
    try {
      order = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "LockedProduct" WHERE "id" = ${locked.id} FOR UPDATE`;
        if (await tx.order.findUnique({ where: { lockedProductId: locked.id } }))
          throw new ConflictException({ code: 'order-exists' });
        const saved = await tx.order.create({
          data: {
            lockedProductId: locked.id,
            customerId: customer.id,
            depositId: payment.id,
            depositAmount: payment.amount,
            depositPaidAt: payment.paidAt,
            depositTransId: payment.transId,
            phone: body.phone,
            contactName: body.contactName ?? '',
            deliveryAddress: body.deliveryAddress ?? '',
            note: body.note ?? '',
            originalSnapshot: json,
            snapshot: json,
            confirmDueAt: new Date(this.clock.now().getTime() + CONFIRM_WINDOW_MS),
            events: {
              create: {
                actorId: customer.id,
                action: 'CREATED',
                note: body.note ?? '',
                data: json,
              },
            },
          },
          include: { customer: { select: { id: true, name: true, email: true } } },
        });
        await tx.discountReservation.updateMany({
          where: { lockedProductId: locked.id, redeemedAt: null },
          data: { redeemedAt: payment.paidAt },
        });
        return saved;
      });
    } catch (error) {
      // Two submits at once: the unique locked product lets only one through.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({ code: 'order-exists' });
      }
      throw error;
    }
    this.notify(order);
    this.emails.sendCheck(order.id);
    return this.view(customer, order);
  }

  /**
   * The customer's own check. "Đơn đúng" lets the manager confirm without a call; "Cần sửa" puts
   * the order on the phone path at once. Both are answers to the revision the customer saw.
   */
  async reply(customer: AuthUser, id: string, body: OrderReplyDto) {
    const before = await this.prisma.order.findUnique({ where: { id } });
    if (!before || before.customerId !== customer.id) throw new NotFoundException();

    const order = await this.prisma.$transaction(async (tx) => {
      const current = await tx.order.findUniqueOrThrow({ where: { id } });
      if (!current.confirmDueAt || !CUSTOMER_REPLY_FROM.includes(current.status))
        throw new ConflictException({ code: 'wrong-status' });
      if (body.revision !== current.revision)
        throw new ConflictException({ code: 'stale-revision' });
      if (body.reply === current.customerReply)
        throw new ConflictException({ code: 'already-replied' });

      const { count } = await tx.order.updateMany({
        where: { id, revision: current.revision, status: current.status },
        data: {
          revision: { increment: 1 },
          customerReply: body.reply,
          customerRepliedAt: this.clock.now(),
          ...(body.reply === 'CHANGES' ? { status: 'NEGOTIATING' as const } : {}),
        },
      });
      if (!count) throw new ConflictException({ code: 'stale-revision' });
      await tx.orderEvent.create({
        data: {
          orderId: id,
          actorId: customer.id,
          action: body.reply === 'CONFIRMED' ? 'CUSTOMER_CONFIRMED' : 'CUSTOMER_CHANGES',
          note:
            body.reply === 'CONFIRMED'
              ? 'Khách tự xác nhận đơn đúng.'
              : body.note || 'Khách báo cần sửa đơn.',
          data: { revision: current.revision + 1 },
        },
      });
      return tx.order.findUniqueOrThrow({
        where: { id },
        include: { customer: { select: { id: true, name: true, email: true } } },
      });
    });

    this.notify(order);
    return this.view(customer, order);
  }

  /** Admins see every order, production the handed-off ones, customers their own. Newest first. */
  async list(user: AuthUser, page: number) {
    const where: Prisma.OrderWhereInput =
      user.role === Role.ADMIN
        ? {}
        : user.role === Role.PRODUCTION
          ? { status: { in: HANDED } }
          : { customerId: user.id };
    const orders = await this.prisma.order.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...pageArgs(page, user.role === Role.PRODUCTION ? 20 : 50),
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    if (user.role !== Role.CUSTOMER) return orders.map((order) => this.view(user, order));
    // The customer's list shows each order with its approved front view, like the design list.
    const fronts = await this.prisma.productView.findMany({
      where: {
        type: 'FRONT',
        status: 'APPROVED',
        session: { locked: { id: { in: orders.map((order) => order.lockedProductId) } } },
      },
      select: {
        version: { select: { fileId: true } },
        session: { select: { locked: { select: { id: true } } } },
      },
    });
    const frontFile = new Map(
      fronts.map((view) => [view.session.locked?.id, view.version?.fileId]),
    );
    return Promise.all(
      orders.map(async (order) => {
        const fileId = frontFile.get(order.lockedProductId);
        return {
          ...this.view(user, order),
          imageUrl: fileId ? (await this.files.getLink(fileId)).url : null,
        };
      }),
    );
  }

  /** Global workshop monitoring for managers, with consistent counts and pagination. */
  async workshopList(user: AuthUser, page: number, query: WorkshopOrdersQuery) {
    if (user.role !== Role.ADMIN && user.role !== Role.PRODUCTION) throw new ForbiddenException();
    const pageSize = user.role === Role.PRODUCTION ? 20 : 50;
    const text = query.search?.trim();
    const base: Prisma.OrderWhereInput = {
      status: { in: HANDED },
      ...(text
        ? {
            OR: [
              { id: { contains: text, mode: 'insensitive' } },
              { code: { contains: text, mode: 'insensitive' } },
              { contactName: { contains: text, mode: 'insensitive' } },
              { phone: { contains: text } },
              { deliveryAddress: { contains: text, mode: 'insensitive' } },
              { customer: { name: { contains: text, mode: 'insensitive' } } },
              { customer: { email: { contains: text, mode: 'insensitive' } } },
              {
                snapshot: { path: ['product', 'name'], string_contains: text, mode: 'insensitive' },
              },
            ],
          }
        : {}),
    };
    const where = query.status ? { ...base, status: query.status } : base;
    const direction = query.sort === 'newest' ? 'desc' : 'asc';
    const groupQuery = this.prisma.order.groupBy({
      by: ['status'],
      orderBy: { status: 'asc' },
      where: base,
      _count: { _all: true },
    });
    const [orders, total, grouped] = await this.prisma.$transaction(
      [
        this.prisma.order.findMany({
          where,
          orderBy: [{ updatedAt: direction }, { id: 'asc' }],
          ...pageArgs(page, pageSize),
          include: {
            customer: { select: { id: true, name: true, email: true } },
            events: {
              where: { action: { in: ['HANDOFF', ...WORKSHOP_ACTIONS] } },
              orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
              include: { actor: { select: { name: true, role: true } } },
            },
          },
        }),
        this.prisma.order.count({ where }),
        groupQuery,
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const counts = Object.fromEntries(HANDED.map((status) => [status, 0]));
    for (const group of grouped) counts[group.status] = group._count._all;
    return {
      items: orders.map((order) => ({
        ...this.view(user, order),
        handedOffAt: order.events.find((event) => event.action === 'HANDOFF')?.createdAt ?? null,
        lastWorkshopUpdate: order.events[0] ? this.history(user, [order.events[0]])[0] : null,
      })),
      total,
      page,
      pageSize,
      counts,
    };
  }

  /** One order with its history and the locked product's images, answers and uploads. */
  async get(user: AuthUser, id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, email: true } },
        events: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { name: true, role: true } } },
        },
      },
    });
    if (!order || !this.canSee(user, order)) throw new NotFoundException();
    return {
      ...this.view(user, order),
      events: this.history(user, order.events),
      design: await this.views.handover(order.lockedProductId),
    };
  }

  /**
   * One approved view image of the order, for "Tải ảnh". The file name says the order and the
   * view, such as `DH-0012-mat-truoc.png`, so the workshop can save it without renaming.
   */
  async viewFile(user: AuthUser, id: string, fileId: string) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order || !this.canSee(user, order)) throw new NotFoundException();
    const view = await this.prisma.productView.findFirst({
      where: {
        status: 'APPROVED',
        version: { fileId },
        session: { locked: { id: order.lockedProductId } },
      },
    });
    if (!view) throw new NotFoundException();
    const image = await this.files.readImage(fileId);
    const ext =
      { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[image.mimeType] ?? 'bin';
    const name = {
      FRONT: 'mat-truoc',
      BACK: 'mat-sau',
      CLOSE_UP: 'can-canh',
      EXTRA: `goc-them-${view.position + 1}`,
    }[view.type];
    return { ...image, fileName: `${order.code}-${name}.${ext}` };
  }

  /** Admins confirm and hand off; production receives, manufactures and ships in order. */
  async act(user: AuthUser, id: string, body: OrderActionDto) {
    if (user.role !== actionRole(body.action)) throw new ForbiddenException();

    const before = await this.prisma.order.findUnique({ where: { id } });
    if (!before || !this.canSee(user, before)) throw new NotFoundException();
    // Read outside the transaction; the revision check below catches any change meanwhile.
    const paidSnapshot = before.snapshot as unknown as OrderSnapshot;
    if (
      before.depositId &&
      body.action === 'ADJUST' &&
      ((body.quantity !== undefined && body.quantity !== paidSnapshot.quantity) ||
        (body.unitPrice !== undefined && body.unitPrice !== paidSnapshot.quote?.unitPrice))
    )
      throw new ConflictException({ code: 'deposit-price-locked' });
    const adjusted = body.action === 'ADJUST' ? await this.adjusted(before, body) : null;
    if (
      before.depositId &&
      adjusted?.quote?.total !== undefined &&
      adjusted.quote.total !== (before.snapshot as unknown as OrderSnapshot).quote?.total
    ) {
      throw new ConflictException({ code: 'deposit-price-locked' });
    }

    const order = await this.prisma.$transaction(async (tx) => {
      const current = await tx.order.findUniqueOrThrow({ where: { id } });
      if (!ACTION_FROM[body.action].includes(current.status)) {
        throw new ConflictException({ code: 'wrong-status' });
      }
      if (body.revision !== current.revision) {
        throw new ConflictException({ code: 'stale-revision' });
      }

      const data: Prisma.OrderUpdateManyMutationInput = { revision: { increment: 1 } };
      switch (body.action) {
        case 'CALLBACK':
          if (!body.nextContactAt || new Date(body.nextContactAt) <= this.clock.now()) {
            throw new BadRequestException({ code: 'callback-time' });
          }
          Object.assign(data, { status: 'CALLBACK', nextContactAt: new Date(body.nextContactAt) });
          break;
        case 'ADJUST':
          Object.assign(data, {
            status: 'NEGOTIATING',
            snapshot: adjusted as unknown as Prisma.InputJsonObject,
            confirmedRevision: null,
            nextContactAt: null,
            // The customer checked the order before this change, so their answer no longer holds.
            customerReply: null,
            customerRepliedAt: null,
            ...(body.phone ? { phone: body.phone } : {}),
            ...(body.contactName !== undefined ? { contactName: body.contactName } : {}),
            ...(body.deliveryAddress !== undefined
              ? { deliveryAddress: body.deliveryAddress }
              : {}),
          });
          break;
        case 'CANCEL':
          Object.assign(data, { status: 'CANCELLED', nextContactAt: null });
          break;
        case 'CONFIRM':
          if (!(current.snapshot as unknown as OrderSnapshot).quote) {
            throw new ConflictException({ code: 'no-price' });
          }
          // The customer agreed to this order as it will stand after this step.
          Object.assign(data, {
            status: 'CONFIRMED',
            confirmedRevision: current.revision + 1,
            nextContactAt: null,
          });
          break;
        case 'HANDOFF':
          if (current.confirmedRevision !== current.revision) {
            throw new ConflictException({ code: 'not-confirmed' });
          }
          Object.assign(data, { status: 'HANDED_OFF', handoffNote: body.note });
          break;
        case 'RECEIVE':
          Object.assign(data, { status: 'RECEIVED' });
          break;
        case 'START_PRODUCTION':
          Object.assign(data, { status: 'IN_PRODUCTION' });
          break;
        case 'COMPLETE_PRODUCTION':
          Object.assign(data, { status: 'PRODUCED' });
          break;
        case 'SHIP':
          Object.assign(data, { status: 'SHIPPED' });
          break;
      }

      const { count } = await tx.order.updateMany({
        where: { id, revision: current.revision, status: current.status },
        data,
      });
      if (!count) throw new ConflictException({ code: 'stale-revision' });

      const { action, note, revision: _, ...changes } = body;
      await tx.orderEvent.create({
        data: {
          orderId: id,
          actorId: user.id,
          action,
          note,
          data: {
            ...changes,
            revision: current.revision + 1,
            ...(adjusted ? { snapshot: adjusted as unknown as Prisma.InputJsonObject } : {}),
          },
        },
      });
      return tx.order.findUniqueOrThrow({
        where: { id },
        include: { customer: { select: { id: true, name: true, email: true } } },
      });
    });

    this.notify(order);
    return this.view(user, order);
  }

  /** Size, quantity and price may change by phone; shirt, colour and material stay as designed. */
  private async adjusted(order: Order, body: OrderActionDto): Promise<OrderSnapshot> {
    const snapshot = order.snapshot as unknown as OrderSnapshot;
    if (
      snapshot.members &&
      ((body.quantity !== undefined && body.quantity !== snapshot.quantity) ||
        (body.size !== undefined && body.size !== snapshot.size))
    )
      throw new BadRequestException('Size and quantity must match the approved roster');
    if (body.size !== undefined && body.size !== snapshot.size) {
      const product = await this.catalog.getProduct(snapshot.product.id);
      if (!product?.sizes.some((size) => size.id === body.size)) {
        throw new BadRequestException({ code: 'bad-size' });
      }
    }
    const quantity = body.quantity ?? snapshot.quantity;
    if (
      order.depositId &&
      quantity === snapshot.quantity &&
      (body.unitPrice === undefined || body.unitPrice === snapshot.quote?.unitPrice)
    )
      return { ...snapshot, size: body.size ?? snapshot.size };
    if (body.unitPrice !== undefined) {
      return {
        ...snapshot,
        size: body.size ?? snapshot.size,
        quantity,
        quote: adminQuote(body.unitPrice, quantity),
        priceSource: 'ADMIN',
      };
    }
    const quote = snapshot.quote && {
      ...snapshot.quote,
      quantity,
      total:
        quantity === snapshot.quantity ? snapshot.quote.total : snapshot.quote.unitPrice * quantity,
    };
    return { ...snapshot, size: body.size ?? snapshot.size, quantity, quote };
  }

  private canSee(user: AuthUser, order: Order) {
    if (user.role === Role.ADMIN) return true;
    if (user.role === Role.PRODUCTION) return HANDED.includes(order.status);
    return user.role === Role.CUSTOMER && order.customerId === user.id;
  }

  /** Production gets printing and delivery details, without price or internal call notes. */
  private view(user: AuthUser, order: Order & { customer?: OrderWithCustomer['customer'] }) {
    const snapshot = order.snapshot as unknown as OrderSnapshot;
    if (user.role === Role.PRODUCTION) {
      return {
        id: order.id,
        code: order.code,
        status: order.status,
        // Every workshop transition checks the revision displayed to the operator.
        revision: order.revision,
        phone: order.phone,
        contactName: order.contactName || order.customer?.name || '',
        deliveryAddress: order.deliveryAddress,
        handoffNote: order.handoffNote,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        snapshot: printSpecs(snapshot),
      };
    }
    return {
      id: order.id,
      code: order.code,
      lockedProductId: order.lockedProductId,
      status: order.status,
      revision: order.revision,
      confirmedRevision: order.confirmedRevision,
      phone: order.phone,
      contactName: order.contactName,
      deliveryAddress: order.deliveryAddress,
      depositAmount: order.depositAmount,
      depositPaidAt: order.depositPaidAt,
      depositTransId: order.depositTransId,
      balanceDue: Math.max(0, (snapshot.quote?.total ?? 0) - order.depositAmount),
      note: order.note,
      nextContactAt: order.nextContactAt,
      customerReply: order.customerReply,
      customerRepliedAt: order.customerRepliedAt,
      confirmDueAt: order.confirmDueAt,
      customerCheck: customerCheck(order, this.clock.now()),
      handoffNote: order.handoffNote,
      snapshot,
      originalSnapshot: order.originalSnapshot as unknown as OrderSnapshot,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      ...(user.role === Role.ADMIN && order.customer ? { customer: order.customer } : {}),
    };
  }

  /** Admins see every note; the customer sees what happened and when, not the admins' notes. */
  private history(user: AuthUser, events: EventWithActor[]) {
    if (user.role === Role.PRODUCTION) {
      return events
        .filter(
          (event) =>
            event.action === 'HANDOFF' || WORKSHOP_ACTIONS.includes(event.action as OrderAction),
        )
        .map((event) => ({
          id: event.id,
          action: event.action,
          note: event.note,
          actor: event.actor,
          createdAt: event.createdAt,
        }));
    }
    return events.map((event) =>
      user.role === Role.ADMIN
        ? {
            id: event.id,
            action: event.action,
            note: event.note,
            data: event.data,
            actor: event.actor,
            createdAt: event.createdAt,
          }
        : { id: event.id, action: event.action, createdAt: event.createdAt },
    );
  }

  private notify(order: Order) {
    const event = { orderId: order.id, status: order.status };
    this.realtime.emitToUser(order.customerId, ORDER_EVENT, event);
    this.realtime.emitToRole(Role.ADMIN, ORDER_EVENT, event);
    if (HANDED.includes(order.status)) {
      this.realtime.emitToRole(Role.PRODUCTION, ORDER_EVENT, event);
    }
  }
}
