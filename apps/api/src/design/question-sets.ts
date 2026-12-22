import { NUMBER_STYLES, TEXT_STYLES, type Lettering, type PrintSize } from '@shirt-design/shared';
import { ShirtType } from '../integrations/catalog/catalog.port.js';
import {
  ChoiceQuestion,
  ColourChoice,
  Question,
  QuestionOption,
  QuestionSection,
  QuestionSet,
} from './question-set.types.js';
import { NO_TEMPLATE } from './templates.js';

// The shopping-style set (docs/05-question-set-redesign.md, approved 2026-11-30). Each section
// is one step of the question page. Material, shirt colour, size and quantity come from the
// product step, so they are not asked here. A template fills in most answers, so a customer
// can keep its choices and go on.

const choice = (
  id: string,
  label: string,
  options: QuestionOption[],
  extra: Partial<ChoiceQuestion> = {},
): ChoiceQuestion => ({ id, type: 'choice', label, required: true, options, ...extra });

const YES_NO: QuestionOption[] = [
  { value: 'yes', label: 'Có' },
  { value: 'no', label: 'Không' },
];

const FROM_SCRATCH = { questionId: 'template', equals: NO_TEMPLATE };

/** The accent palette. Values reach the prompt with their hex. */
export const ACCENT_COLOURS: ColourChoice[] = [
  { value: 'red', label: 'Đỏ', hex: '#dc2626' },
  { value: 'orange', label: 'Cam', hex: '#ea580c' },
  { value: 'yellow', label: 'Vàng', hex: '#facc15' },
  { value: 'green', label: 'Xanh lá', hex: '#16a34a' },
  { value: 'teal', label: 'Xanh ngọc', hex: '#0d9488' },
  { value: 'blue', label: 'Xanh dương', hex: '#2563eb' },
  { value: 'navy', label: 'Xanh navy', hex: '#1e2a55' },
  { value: 'purple', label: 'Tím', hex: '#7c3aed' },
  { value: 'pink', label: 'Hồng', hex: '#ec4899' },
  { value: 'black', label: 'Đen', hex: '#111111' },
  { value: 'white', label: 'Trắng', hex: '#ffffff' },
  { value: 'grey', label: 'Xám', hex: '#9ca3af' },
];

const template = (): Question => ({
  id: 'template',
  type: 'template',
  label: 'Mẫu áo',
  required: true,
});

// Asked only on "Tự thiết kế từ đầu"; a template already carries them.
const occasion = choice(
  'occasion',
  'Áo dành cho ai hoặc dịp nào?',
  [
    { value: 'personal', label: 'Cá nhân' },
    { value: 'group', label: 'Nhóm hoặc lớp' },
    { value: 'team', label: 'Đội' },
    { value: 'company', label: 'Công ty' },
    { value: 'event', label: 'Sự kiện' },
    { value: 'gift', label: 'Quà tặng' },
  ],
  { visibleWhen: FROM_SCRATCH },
);

const style = choice(
  'style',
  'Bạn thích phong cách nào?',
  [
    { value: 'minimal', label: 'Tối giản' },
    { value: 'energetic', label: 'Năng động' },
    { value: 'bold', label: 'Cá tính' },
    { value: 'cute', label: 'Dễ thương' },
    { value: 'classic', label: 'Cổ điển' },
  ],
  { visibleWhen: FROM_SCRATCH },
);

const shirtText: Question[] = [
  {
    id: 'has_text',
    type: 'choice',
    label: 'Thêm chữ lên áo?',
    required: true,
    options: YES_NO,
  },
  {
    id: 'text_content',
    type: 'text',
    label: 'Nhập chính xác nội dung chữ',
    hint: 'Viết đúng dấu tiếng Việt, áo sẽ in y như vậy.',
    required: true,
    visibleWhen: { questionId: 'has_text', equals: 'yes' },
  },
];

/** The three print sizes the kit page offers; packages/shared says how large each one is. */
const PRINT_SIZE_OPTIONS: (QuestionOption & { value: PrintSize })[] = [
  { value: 'small', label: 'Nhỏ' },
  { value: 'medium', label: 'Vừa' },
  { value: 'large', label: 'Lớn' },
];

const styleOptions = (styles: readonly Lettering[]): QuestionOption[] =>
  styles.map(({ value, label }) => ({ value, label }));

// Optional: drafts from before the kit page have no sizes, and the prompt then names none.
const teamName: Question[] = [
  {
    id: 'team_name',
    type: 'text',
    label: 'Tên đội (nếu cần in)',
    required: false,
  },
  choice('team_name_size', 'Cỡ chữ tên đội', PRINT_SIZE_OPTIONS, { required: false }),
  choice('team_name_font', 'Kiểu chữ tên đội', styleOptions(TEXT_STYLES), { required: false }),
];

const logoBrief: Question = {
  id: 'logo_brief',
  type: 'text',
  label: 'Mô tả logo',
  required: false,
};

const backPrint = choice(
  'back_print',
  'Mặt sau để trơn hay có in?',
  [
    { value: 'plain', label: 'Để trơn' },
    { value: 'printed', label: 'Có in' },
  ],
  { atBack: true },
);

const teamBack: Question[] = [
  backPrint,
  // One of TEXT_STYLES by its label, or a font the customer typed.
  { id: 'back_font', type: 'text', label: 'Kiểu chữ tên sau lưng', required: false, atBack: true },
  choice('number_font', 'Kiểu số', styleOptions(NUMBER_STYLES), {
    required: false,
    atBack: true,
  }),
  { id: 'name_lines', type: 'text', label: 'Số dòng cho tên dài', required: false, atBack: true },
  {
    id: 'sample_name',
    type: 'text',
    label: 'Tên in thử trên ảnh mẫu',
    hint: 'Ví dụ: TUẤN. Tên và số thật của từng người sẽ chốt khi cửa hàng gọi cho bạn.',
    required: false,
    atBack: true,
    placeholder: 'TUẤN',
  },
  {
    id: 'sample_number',
    type: 'text',
    label: 'Số in thử trên ảnh mẫu',
    required: false,
    atBack: true,
    placeholder: '10',
  },
];

const colours: QuestionSection = {
  title: 'Màu',
  questions: [
    {
      id: 'accent_colours',
      type: 'colours',
      label: 'Chọn tối đa 3 màu điểm nhấn cho hình in và chi tiết áo',
      hint: 'Màu vải áo bạn đã chọn ở bước trước.',
      required: false,
      options: ACCENT_COLOURS,
      maxPicks: 3,
    },
  ],
};

const logo: QuestionSection = {
  title: 'Logo',
  questions: [
    {
      id: 'has_logo',
      type: 'choice',
      label: 'Đội có logo không?',
      required: true,
      options: YES_NO,
    },
    // Optional since 2026-12-21: football no longer asks the side or the size, and the logo takes the
    // place of the kit's sample logo. Older drafts still carry both.
    choice(
      'logo_position',
      'Logo đặt ở đâu?',
      [
        { value: 'left-chest', label: 'Ngực trái (người mặc)' },
        { value: 'right-chest', label: 'Ngực phải (người mặc)' },
        { value: 'centre-chest', label: 'Giữa ngực' },
      ],
      { required: false, visibleWhen: { questionId: 'has_logo', equals: 'yes' } },
    ),
    choice('logo_size', 'Cỡ logo', PRINT_SIZE_OPTIONS, {
      required: false,
      visibleWhen: { questionId: 'has_logo', equals: 'yes' },
    }),
    {
      id: 'logo_upload',
      type: 'upload',
      label: 'Tải logo lên',
      hint: 'Không bắt buộc. Nếu chưa có file, AI sẽ vẽ một huy hiệu đơn giản.',
      required: false,
      maxFiles: 1,
      visibleWhen: { questionId: 'has_logo', equals: 'yes' },
    },
  ],
};

const notes: QuestionSection = {
  title: 'Ghi chú',
  questions: [
    {
      id: 'unwanted',
      type: 'text',
      label: 'Có gì bạn không muốn xuất hiện trên áo?',
      required: false,
    },
    {
      id: 'notes',
      type: 'longText',
      label: 'Bạn muốn dặn thêm gì không?',
      required: false,
    },
  ],
};

const patternQuestions: Question[] = [
  {
    id: 'pattern',
    type: 'choice',
    label: 'Mẫu áo đội',
    required: true,
    options: [
      { value: 'plain', label: 'Trơn' },
      { value: 'vertical-stripes', label: 'Sọc dọc' },
      { value: 'horizontal-stripes', label: 'Sọc ngang' },
      { value: 'diagonal-stripes', label: 'Sọc chéo' },
      { value: 'gradient', label: 'Chuyển màu' },
      { value: 'custom-description', label: 'Mô tả mẫu' },
      { value: 'custom-image', label: 'Gửi ảnh mẫu' },
    ],
  },
  {
    id: 'pattern_description',
    type: 'longText',
    label: 'Mô tả mẫu áo đội',
    required: true,
    visibleWhen: { questionId: 'pattern', equals: 'custom-description' },
  },
  {
    id: 'reference_upload',
    type: 'upload',
    label: 'Ảnh áo mẫu',
    required: true,
    maxFiles: 1,
    visibleWhen: { questionId: 'pattern', equals: 'custom-image' },
  },
];

const optional = <T extends Question>(question: T): T => ({ ...question, required: false });

/**
 * Since 2026-12-22 a printed shirt asks two things only. From a template: what to change in its
 * print, which may be nothing. For the customer's own print: the picture or its description; the
 * shirt colour is part of the product. The other questions here are not asked any more, and stay so
 * older designs keep their answers.
 */
const PRINTED: QuestionSet = {
  sections: [
    { title: 'Mẫu áo', questions: [template()] },
    {
      title: 'Nội dung in',
      questions: [
        optional(occasion),
        optional(style),
        choice(
          'theme',
          'Hình in về chủ đề gì?',
          [
            { value: 'animals', label: 'Động vật' },
            { value: 'landscape', label: 'Phong cảnh' },
            { value: 'typography', label: 'Chữ nghệ thuật' },
            { value: 'emblem', label: 'Biểu tượng lớp hoặc nhóm' },
            { value: 'character', label: 'Nhân vật hoạt hình' },
            { value: 'geometric', label: 'Họa tiết hình học' },
            { value: 'sport', label: 'Thể thao' },
            { value: 'other', label: 'Ý tưởng khác' },
          ],
          { required: false, visibleWhen: FROM_SCRATCH },
        ),
        {
          id: 'main_image',
          type: 'longText',
          label: 'Mô tả hình in hoặc điều muốn sửa',
          hint: 'Không bắt buộc nếu bạn đã chọn mẫu.',
          required: false,
          requiredWhen: FROM_SCRATCH,
        },
        ...shirtText.map(optional),
      ],
    },
    colours,
    {
      title: 'Chi tiết áo',
      questions: [
        choice(
          'image_style',
          'Hình theo kiểu nào?',
          [
            { value: 'cartoon', label: 'Hoạt hình' },
            { value: 'hand-drawn', label: 'Vẽ tay' },
            { value: 'photo', label: 'Giống ảnh chụp' },
            { value: 'text-only', label: 'Chỉ có chữ' },
          ],
          { required: false },
        ),
        choice(
          'print_placement',
          'In ở đâu, to hay nhỏ?',
          [
            { value: 'large-centre-chest', label: 'To giữa ngực' },
            { value: 'small-left-chest', label: 'Nhỏ ở ngực trái (người mặc)' },
            { value: 'full-front', label: 'In kín mặt trước' },
          ],
          { required: false },
        ),
        backPrint,
        {
          id: 'back_description',
          type: 'text',
          label: 'Mặt sau in gì?',
          required: true,
          atBack: true,
          visibleWhen: { questionId: 'back_print', equals: 'printed' },
        },
      ],
    },
    {
      title: 'Ghi chú',
      questions: [
        {
          id: 'reference_upload',
          type: 'upload',
          label: 'Ảnh tham khảo (nếu có)',
          required: false,
          maxFiles: 3,
        },
        ...notes.questions,
      ],
    },
  ],
  retired: ['colours_include', 'colours_avoid'],
};

const FOOTBALL: QuestionSet = {
  sections: [
    { title: 'Mẫu áo', questions: [template()] },
    {
      title: 'Nội dung in',
      questions: [
        occasion,
        style,
        ...teamName,
        logoBrief,
        ...teamBack,
        { id: 'sponsor', type: 'text', label: 'Tên nhà tài trợ (nếu có)', required: false },
        ...shirtText,
      ],
    },
    colours,
    logo,
    {
      title: 'Chi tiết áo',
      questions: [
        ...patternQuestions,
        choice('collar', 'Bạn muốn kiểu cổ nào?', [
          { value: 'round', label: 'Cổ tròn' },
          { value: 'v-neck', label: 'Cổ tim' },
          { value: 'polo', label: 'Cổ polo' },
        ]),
      ],
    },
    notes,
  ],
  retired: ['colours_include', 'colours_avoid'],
};

const VOLLEYBALL: QuestionSet = {
  sections: [
    { title: 'Mẫu áo', questions: [template()] },
    {
      title: 'Nội dung in',
      questions: [occasion, style, ...teamName, logoBrief, ...teamBack, ...shirtText],
    },
    colours,
    logo,
    {
      title: 'Chi tiết áo',
      questions: [
        choice('sleeve', 'Bạn muốn kiểu tay nào?', [
          { value: 'sleeveless', label: 'Sát nách' },
          { value: 'short', label: 'Tay ngắn' },
        ]),
        ...patternQuestions,
        choice('number_position', 'Số áo in ở đâu?', [
          { value: 'front', label: 'Mặt trước' },
          { value: 'back', label: 'Mặt sau' },
          { value: 'both', label: 'Cả hai mặt' },
        ]),
        choice(
          'libero',
          'Có cần áo libero khác màu không?',
          [
            { value: 'no', label: 'Không cần' },
            { value: 'yes', label: 'Có, thêm áo libero' },
          ],
          {
            hint: 'Libero là cầu thủ chuyên phòng thủ, theo luật phải mặc áo khác màu với cả đội.',
          },
        ),
        {
          id: 'libero_note',
          type: 'text',
          label: 'Áo libero màu gì?',
          required: false,
          visibleWhen: { questionId: 'libero', equals: 'yes' },
        },
      ],
    },
    notes,
  ],
  retired: ['colours_include', 'colours_avoid'],
};

export const QUESTION_SETS: Record<ShirtType, QuestionSet> = { PRINTED, FOOTBALL, VOLLEYBALL };
