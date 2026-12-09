import { MAX_FILE_SIZE } from '@shirt-design/shared';
import { api, ApiError } from './client';
import { getImageUrl } from './design';

const IMAGE_TYPES = ['image/png', 'image/jpeg'];

const PDF_TYPE = 'application/pdf';

type UploadPurpose = 'REFERENCE' | 'CHAT' | 'FINAL_DESIGN';

/** Uploads straight to storage, then confirms it so the API checks the real file. */
async function upload(file: File, purpose: UploadPurpose) {
  const ticket = await api<{
    fileId: string;
    uploadUrl: string;
    headers: Record<string, string>;
  }>('/files/upload-url', {
    method: 'POST',
    body: JSON.stringify({ mimeType: file.type, size: file.size, purpose }),
  });

  const stored = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: ticket.headers,
    body: file,
  }).catch(() => null);
  if (!stored?.ok) throw new ApiError('Không tải được tệp lên kho lưu trữ. Hãy thử lại.');

  await api<void>(`/files/${ticket.fileId}/complete`, { method: 'POST' }).catch((error) => {
    if (error instanceof ApiError && error.status === 400) {
      throw new ApiError('Nội dung tệp không đúng với loại tệp. Hãy chọn tệp khác.');
    }
    throw error;
  });
  return ticket.fileId;
}

function checkImage(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new ApiError('Chỉ nhận ảnh PNG hoặc JPG. Hãy chọn tệp khác.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new ApiError('Ảnh lớn hơn 10 MB. Hãy chọn ảnh nhỏ hơn.');
  }
}

/** Uploads an image, then returns a link to view it. */
export async function uploadImage(file: File) {
  checkImage(file);
  const fileId = await upload(file, 'REFERENCE');
  return { fileId, url: await getImageUrl(fileId) };
}

export async function uploadChatImage(file: File, purpose: 'CHAT' | 'FINAL_DESIGN') {
  checkImage(file);
  return upload(file, purpose);
}

export async function uploadChatFile(file: File) {
  if (![...IMAGE_TYPES, PDF_TYPE].includes(file.type)) {
    throw new ApiError('Chỉ gửi được tệp PNG, JPG hoặc PDF. Hãy chọn tệp khác.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new ApiError('Tệp lớn hơn 10 MB. Hãy chọn tệp nhỏ hơn.');
  }
  return upload(file, 'CHAT');
}
