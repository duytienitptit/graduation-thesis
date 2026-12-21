import type { Metadata } from 'next';
import { GalleryBrowser } from '@/components/print-gallery';
import { ErrorNote } from '@/components/error-note';
import { startingPrices } from '@/lib/starting-prices';
import { loadProducts, loadTemplates } from '@/lib/templates-server';

export const metadata: Metadata = { title: 'Thư viện mẫu · FaxTech' };

export default async function Gallery() {
  const [templates, products] = await Promise.all([loadTemplates(), loadProducts()]);
  return (
    <div className="space-y-8 py-6 sm:py-10">
      <div>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Thư viện mẫu</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Chọn mẫu bạn thích, thêm logo và tên đội, rồi nhờ AI hoặc designer làm tiếp.
        </p>
      </div>
      {templates ? (
        <GalleryBrowser templates={templates} prices={startingPrices(products)} />
      ) : (
        <ErrorNote>Chưa tải được thư viện mẫu. Hãy tải lại trang sau ít phút.</ErrorNote>
      )}
    </div>
  );
}
