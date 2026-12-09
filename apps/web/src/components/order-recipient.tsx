export function OrderRecipient({
  order,
}: {
  order: { contactName?: string; phone?: string; deliveryAddress?: string };
}) {
  return (
    <section className="panel">
      <h2 className="text-lg font-medium">Thông tin nhận hàng</h2>
      <dl className="mt-4 grid gap-5 text-sm sm:grid-cols-[1fr_1fr_2fr]">
        <div className="min-w-0">
          <dt className="text-muted-foreground">Tên người nhận</dt>
          <dd className="mt-2 font-medium break-words">
            {order.contactName || 'Chưa có tên người nhận'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Số điện thoại</dt>
          <dd className="mt-2 font-medium tabular-nums break-words">
            {order.phone ? (
              <a href={`tel:${order.phone}`} className="underline underline-offset-4">
                {order.phone}
              </a>
            ) : (
              'Chưa có số điện thoại'
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-muted-foreground">Địa chỉ nhận hàng</dt>
          <dd className="mt-2 whitespace-pre-line break-words">
            {order.deliveryAddress ||
              'Chưa có địa chỉ nhận hàng — hãy liên hệ người quản lí để bổ sung.'}
          </dd>
        </div>
      </dl>
    </section>
  );
}
