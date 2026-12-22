/**
 * Messages for the API's `prompt-rejected` error: the prompt checker refused what the customer
 * typed. `reason` and `questionId` come from the API (apps/api/src/ai/prompt-checker.ts).
 */
const REASONS: Record<string, string> = {
  'off-topic':
    'Yêu cầu này không phải thiết kế áo nên AI không tạo được. Bạn mô tả hình in trên áo giúp nhé.',
  injection:
    'Nội dung có câu ra lệnh cho AI nên không gửi được. Bạn chỉ cần mô tả thiết kế áo thôi nhé.',
  harmful:
    'Nội dung có thể vi phạm quy định (khiêu dâm, bạo lực, thù ghét…) nên không gửi được. Bạn sửa lại giúp nhé.',
  'offensive-text': 'Chữ in lên áo có từ ngữ không phù hợp. Bạn đổi sang chữ khác giúp nhé.',
};

/** The typed fields, by question id, named as the studio forms label them. */
const FIELDS: Record<string, string> = {
  main_image: 'Mô tả hình in',
  text_content: 'Chữ in kèm hình',
  team_name: 'Tên đội',
  sponsor: 'Nhà tài trợ',
  logo_brief: 'Mô tả logo',
  pattern_description: 'Mô tả mẫu áo',
  unwanted: 'Không muốn xuất hiện trên áo',
  notes: 'Ghi chú cho thiết kế',
  libero_note: 'Màu áo libero',
  sample_name: 'Tên mẫu',
  sample_number: 'Số áo mẫu',
  back_description: 'Mặt sau in gì?',
  back_font: 'Kiểu chữ',
  request: 'Yêu cầu sửa',
  note: 'Ghi chú',
};

export function promptRejectedMessage(reason?: unknown, questionId?: unknown) {
  const text = REASONS[String(reason)] ?? REASONS['off-topic'];
  const field = FIELDS[String(questionId)];
  return field ? `Mục “${field}”: ${text}` : text;
}
