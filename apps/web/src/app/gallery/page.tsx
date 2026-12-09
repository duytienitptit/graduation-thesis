import { GalleryBrowser } from '@/components/print-gallery';

export default function Gallery() {
  return (
    <div className="space-y-10 py-8 sm:py-12">
      <div>
        <h1 className="font-display text-4xl sm:text-6xl">Thư viện mẫu</h1>
        <p className="mt-3 text-muted-foreground">
          Chọn mẫu có sẵn để bắt đầu thiết kế nhanh. Di chuột vào ảnh bộ thể thao để xem trọn bộ áo, quần và dáng người mặc.
        </p>
      </div>
      <GalleryBrowser />
    </div>
  );
}
