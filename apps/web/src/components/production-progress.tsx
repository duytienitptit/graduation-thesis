import { Stepper } from '@/components/ui/stepper';
import { OrderStatus, WORKSHOP_STATUSES } from '@/lib/api';

const LABELS = ['Chờ tiếp nhận', 'Đã tiếp nhận', 'Đang sản xuất', 'Sản xuất xong', 'Đã gửi hàng'];

export function ProductionProgress({ status }: { status: OrderStatus }) {
  const currentIndex = (WORKSHOP_STATUSES as readonly OrderStatus[]).indexOf(status);
  if (currentIndex < 0) return null;

  return (
    <section className="my-6" aria-label="Tiến độ sản xuất">
      <h2 className="mb-3 text-lg font-medium tracking-tight">Tiến độ sản xuất</h2>
      <Stepper
        steps={WORKSHOP_STATUSES.map((id, index) => ({ id, label: LABELS[index] }))}
        currentIndex={currentIndex}
      />
    </section>
  );
}
