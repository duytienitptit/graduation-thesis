-- Extend the workshop lifecycle without changing existing orders or history.
ALTER TYPE "OrderStatus" ADD VALUE 'IN_PRODUCTION';
ALTER TYPE "OrderStatus" ADD VALUE 'PRODUCED';
ALTER TYPE "OrderStatus" ADD VALUE 'SHIPPED';
