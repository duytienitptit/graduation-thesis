import { GalleryBrowser } from '@/components/print-gallery';
import { ErrorNote } from '@/components/error-note';
import { loadTemplates } from '@/lib/templates-server';

export default async function Gallery() {
  const templates = await loadTemplates();
  return (
    <div className="space-y-10 py-8 sm:py-12">
      <div>
        <h1 className="font-display text-4xl sm:text-6xl">Thư viện mẫu</h1>
        <p className="mt-3 text-muted-foreground">
          Chọn mẫu có sẵn để bắt đầu thiết kế nhanh.
          {/* Touch screens have no hover, so there the kits already show in full. */}
          <span className="[@media(hover:none)]:hidden">
            {' '}
            Di chuột vào ảnh bộ thể thao để xem trọn bộ áo, quần và dáng người mặc.
          </span>
        </p>
      </div>
      {templates ? (
        <GalleryBrowser templates={templates} />
      ) : (
        <ErrorNote>Chưa tải được thư viện mẫu. Hãy tải lại trang sau ít phút.</ErrorNote>
      )}
    </div>
  );
}
