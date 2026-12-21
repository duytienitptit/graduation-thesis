import { ShirtType } from '../integrations/catalog/catalog.port.js';

import type {
  KitColour,
  KitCut,
  KitGroup,
  KitInk,
  KitSleeve,
  Occasion,
} from '@shirt-design/shared';
export type { Occasion };

export interface TemplateSeed {
  /** Stable key, also the image file name: `apps/api/assets/templates/<id>.webp`. */
  id: string;
  shirtType: ShirtType;
  /** Vietnamese card title. */
  name: string;
  /** The card's second line, such as "Meme hài · Minh họa giữa ngực". */
  detail: string;
  occasions: Occasion[];
  /** One of the `style` question's values. */
  style: 'minimal' | 'energetic' | 'bold' | 'cute' | 'classic';
  /** Team kits only: the gallery filters. */
  colour?: KitColour;
  cut?: KitCut;
  sleeve?: KitSleeve;
  /**
   * Team kits whose pictures are blank bases (`<id>.webp` and `<id>-back.webp`, one frame, no
   * model): the sample text colour that reads on them. It switches the live preview on.
   */
  ink?: KitInk;
  /** Kits whose pictures carry a sample name and number, as KIT_GROUPS explains. */
  kitGroup?: KitGroup;
  /** Gallery place, smallest first. Without it, the place in this list. */
  sortOrder?: number;
  /** Answers the template fills in; the customer can change any of them. */
  defaults: Record<string, string | string[]>;
  /** English description of the design for the image model. */
  promptHint: string;
  /** `false` seeds the template hidden: its picture points at a real club or player. */
  active?: boolean;
}

/**
 * The first templates, seeded into the DesignTemplate table once (prisma/seed.ts). After that the
 * table is the source: managers edit templates there, and this list only seeds a new database.
 */
const ALL: TemplateSeed[] = [
  {
    id: 'printed-01-capybara-chill',
    shirtType: 'PRINTED',
    name: 'Capybara Chill Đi',
    detail: 'Meme hài · Minh họa giữa ngực',
    occasions: ['friends', 'class', 'family'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'CHILL ĐI',
      accent_colours: ['orange', 'green', 'white'],
    },
    promptHint:
      'A cute retro cartoon illustration of a calm chubby capybara wearing dark sunglasses with an orange tangerine balanced on its head, relaxing in a steaming hot spring, with bold cream text "CHILL ĐI" below.',
  },
  {
    id: 'printed-02-neko-ramen',
    shirtType: 'PRINTED',
    name: 'Mèo đen ăn mì Ramen',
    detail: 'Tranh Nhật · Minh họa giữa ngực',
    occasions: ['friends', 'family', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['red', 'black', 'yellow'],
    },
    promptHint:
      'A vintage Japanese poster illustration of a wide-eyed black cat slurping ramen noodles with chopsticks beside retro red katakana lettering and ramen toppings on warm cream.',
  },
  {
    id: 'printed-03-fly-high',
    shirtType: 'PRINTED',
    name: 'Fly High Streetwear',
    detail: 'Graphic Art · Poster giữa ngực',
    occasions: ['friends', 'event', 'class'],
    style: 'energetic',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'FLY HIGH',
      accent_colours: ['red', 'blue', 'white'],
    },
    promptHint:
      'A bold streetwear graphic poster reading "FLY HIGH" in red block typography above a leaping figure in a hoodie against blue clouds and a cream vintage border.',
  },
  {
    id: 'printed-04-mu-vao-hang',
    shirtType: 'PRINTED',
    name: 'Quỷ Nhỏ Vào Hang',
    detail: 'Meme bóng đá · Minh họa giữa ngực',
    occasions: ['friends', 'team', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'VÀO HANG',
      accent_colours: ['red', 'yellow', 'black'],
    },
    promptHint:
      'A retro cartoon graphic of a cute tired little red devil holding a glowing lantern and a pillow walking into a cozy stone cave beneath a wooden sign reading "VÀO HANG".',
  },
  {
    id: 'printed-05-mu-hen-mua-sau',
    shirtType: 'PRINTED',
    name: 'Hẹn Mùa Sau',
    detail: 'Meme bóng đá · Varsity giữa ngực',
    occasions: ['friends', 'team', 'class'],
    style: 'classic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'HẸN MÙA SAU',
      accent_colours: ['red', 'navy', 'yellow'],
    },
    promptHint:
      'A vintage college varsity graphic of a cheerful cartoon red devil mascot staring through binoculars at a glowing golden trophy in the clouds with bold varsity lettering "HẸN MÙA SAU".',
  },
  {
    id: 'printed-06-mu-nhip-tim',
    shirtType: 'PRINTED',
    name: 'Nhịp Tim 90+5',
    detail: 'Meme bóng đá · Đồ họa giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: "90+5'",
      accent_colours: ['red', 'white'],
    },
    promptHint:
      'A glowing red ECG heartbeat monitor line turning into chaotic rollercoaster spikes with a bouncing red soccer ball and bold text "90+5\'" underneath.',
  },
  {
    id: 'printed-07-mu-hang-5-sao',
    active: false,
    shirtType: 'PRINTED',
    name: 'Hang Động 5 Sao',
    detail: 'Meme hài · Poster giữa ngực',
    occasions: ['friends', 'team', 'family'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'HANG 5 SAO',
      accent_colours: ['red', 'yellow', 'black'],
    },
    promptHint:
      'A cute retro cartoon graphic of a cozy 5-star cave resort interior with five golden stars, sofa, TV, snacks, Wi-Fi icon, and a little red devil chilling in a plain red T-shirt with no logos under bold text "HANG 5 SAO".',
  },
  {
    id: 'printed-08-mu-van-tin',
    shirtType: 'PRINTED',
    name: 'Vẫn Tin',
    detail: 'Meme bóng đá · Minh họa giữa ngực',
    occasions: ['friends', 'team', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'VẪN TIN',
      accent_colours: ['red', 'orange', 'white'],
    },
    promptHint:
      'A funny retro comic illustration of a calm cartoon red devil sipping tea inside a room surrounded by cartoon flames, with bold distressed cream text "VẪN TIN" underneath.',
  },
  {
    id: 'printed-09-mu-chien-thuat',
    shirtType: 'PRINTED',
    name: 'Chiến Thuật 4-0-6',
    detail: 'Meme bóng đá · Bảng phấn giữa ngực',
    occasions: ['team', 'friends', 'class'],
    style: 'energetic',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: '4-0-6',
      accent_colours: ['white', 'yellow', 'red'],
    },
    promptHint:
      'A chaotic chalk-drawn football tactics chalkboard with tangled looping white and yellow arrows, question marks, a confused little red devil scratching its head, and boxed label "4-0-6".',
  },
  {
    id: 'printed-10-mu-dung-goi',
    shirtType: 'PRINTED',
    name: 'Đừng Gọi Sau Trận',
    detail: 'Meme bóng đá · Hoạt hình giữa ngực',
    occasions: ['friends', 'team'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'ĐỪNG GỌI',
      accent_colours: ['white', 'red'],
    },
    promptHint:
      'A witty cartoon illustration of a tiny red devil hiding under a white bedsheet with sad eyes beside a ringing smartphone, with bold cream text "ĐỪNG GỌI" above.',
  },
  {
    id: 'printed-11-cr7-siuuu',
    active: false,
    shirtType: 'PRINTED',
    name: 'Bật Nhảy Ăn Mừng',
    detail: 'Bóng đá · Halftone giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'energetic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'VÀO!!!',
      accent_colours: ['yellow', 'red', 'white'],
    },
    promptHint:
      'A dynamic gold-and-red halftone streetwear graphic of a leaping football player silhouette punching the air in comic speed-lines above huge distressed gold typography "VÀO!!!".',
  },
  {
    id: 'printed-12-cr7-bicycle',
    shirtType: 'PRINTED',
    name: 'Xe Đạp Chổng Ngược',
    detail: 'Bóng đá · Halftone giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'LEGEND 7',
      accent_colours: ['yellow', 'red'],
    },
    promptHint:
      'A dynamic vintage comic halftone streetwear graphic of an athletic footballer silhouette performing an explosive mid-air overhead bicycle kick with red-and-gold shockwaves above bold distressed gold text "LEGEND 7".',
  },
  {
    id: 'printed-13-cr7-goat-7',
    shirtType: 'PRINTED',
    name: 'Dê Ngầu Số 7',
    detail: 'Meme bóng đá · Huy hiệu giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'GOAT 7',
      accent_colours: ['yellow', 'red', 'white'],
    },
    promptHint:
      'A bold streetwear mascot crest featuring a cool cartoon goat wearing golden shutter shades, a red number 7 headband, and a gold chain above bold lettering "GOAT 7".',
  },
  {
    id: 'printed-14-el-mago-m10',
    active: false,
    shirtType: 'PRINTED',
    name: 'Dê Vàng Vô Địch',
    detail: 'Meme bóng đá · Minh họa giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'VÔ ĐỊCH',
      accent_colours: ['blue', 'yellow'],
    },
    promptHint:
      'A charming streetwear mascot illustration of a relaxed cartoon golden goat wearing a plain blue scarf and holding a golden star trophy above bold blue-and-gold text "VÔ ĐỊCH".',
  },
  {
    id: 'printed-15-chay-deadline',
    shirtType: 'PRINTED',
    name: 'Vịt Chạy Deadline',
    detail: 'Meme hài · Minh họa giữa ngực',
    occasions: ['company', 'class', 'friends'],
    style: 'energetic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'DEADLINE',
      accent_colours: ['yellow', 'red', 'orange'],
    },
    promptHint:
      'A hilarious comic graphic of a panicked wide-eyed yellow cartoon duck typing furiously on a flaming smoking laptop with flying coffee cups above bold yellow-and-red text "DEADLINE".',
  },
  {
    id: 'printed-16-meo-van-on',
    shirtType: 'PRINTED',
    name: 'Mèo Khóc Vẫn Ổn',
    detail: 'Meme hài · Dễ thương giữa ngực',
    occasions: ['friends', 'class', 'company'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'VẪN ỔN',
      accent_colours: ['orange', 'black'],
    },
    promptHint:
      'A cute expressive cartoon illustration of a chubby tabby cat with huge teary crying eyes giving an awkward thumbs-up above bold charcoal text "VẪN ỔN".',
  },
  {
    id: 'printed-17-het-tien',
    shirtType: 'PRINTED',
    name: 'Ví Rỗng Hết Tiền',
    detail: 'Meme hài · Retro giữa ngực',
    occasions: ['friends', 'company', 'class'],
    style: 'classic',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'HẾT TIỀN',
      accent_colours: ['orange', 'black'],
    },
    promptHint:
      'A witty vintage framed illustration of an open empty brown leather wallet with two cute cartoon moths flying out and cobwebs inside, above bold black text "HẾT TIỀN".',
  },
  {
    id: 'printed-18-ech-vo-tri',
    shirtType: 'PRINTED',
    name: 'Ếch Xanh Vô Tri',
    detail: 'Meme Việt · Hoạt hình giữa ngực',
    occasions: ['friends', 'class', 'family'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'VÔ TRI',
      accent_colours: ['green', 'red'],
    },
    promptHint:
      'A hilarious minimalist cartoon drawing of a blank-staring derpy green frog sitting on a tiny red plastic street stool sipping iced tea through a straw above bold forest-green text "VÔ TRI".',
  },
  {
    id: 'printed-19-ngong-ngu-da',
    shirtType: 'PRINTED',
    name: 'Ngỗng Lười Ngủ Đã',
    detail: 'Meme hài · Hoạt hình giữa ngực',
    occasions: ['friends', 'family', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'NGỦ ĐÃ',
      accent_colours: ['blue', 'red', 'black'],
    },
    promptHint:
      'A humorous cartoon illustration of a chubby white goose lounging lazily on a blue beanbag wearing dark sunglasses and holding a bag of chips above bold black text "NGỦ ĐÃ".',
  },
  {
    id: 'printed-20-ngu-5-phut',
    shirtType: 'PRINTED',
    name: 'Shiba 5 Phút Nữa',
    detail: 'Meme hài · Dễ thương giữa ngực',
    occasions: ['friends', 'class', 'family'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: '5 PHÚT NỮA',
      accent_colours: ['navy', 'red', 'orange'],
    },
    promptHint:
      'A cute cozy cartoon illustration of a sleepy chubby shiba dog wrapped tightly in a blanket burrito hugging a ringing red alarm clock above bold dark navy text "5 PHÚT NỮA".',
  },
  {
    id: 'printed-21-antony-xoay',
    shirtType: 'PRINTED',
    name: 'Xoay 360°',
    detail: 'Meme bóng đá · Hoạt hình giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'energetic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'XOAY 360°',
      accent_colours: ['yellow', 'red'],
    },
    promptHint:
      'A retro comic streetwear graphic of a funny cartoon footballer spinning rapidly in place like a tornado whirlwind with glowing gold-and-red swirl rings and a soccer ball at his feet above bold text "XOAY 360°".',
  },
  {
    id: 'printed-22-check-var',
    shirtType: 'PRINTED',
    name: 'Trọng Tài Check VAR',
    detail: 'Meme bóng đá · Retro giữa ngực',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'CHECK VAR',
      accent_colours: ['yellow', 'white'],
    },
    promptHint:
      'A witty retro cartoon graphic of a goofy referee in a striped jersey wearing giant magnifying glasses drawing a glowing neon VAR TV rectangle in the air above bold yellow-and-white text "CHECK VAR".',
  },
  {
    id: 'printed-23-ganh-team',
    shirtType: 'PRINTED',
    name: 'Đội Trưởng Gánh Team',
    detail: 'Meme bóng đá · Hoạt hình giữa ngực',
    occasions: ['team', 'friends', 'class'],
    style: 'energetic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'GÁNH TEAM',
      accent_colours: ['white', 'yellow', 'red'],
    },
    promptHint:
      'A funny vintage cartoon illustration of a straining footballer carrying a giant sofa full of chilling teammates eating snacks on his back above bold cream-and-yellow text "GÁNH TEAM".',
  },
  {
    id: 'printed-24-di-lam-vi-tien',
    shirtType: 'PRINTED',
    name: 'Mèo Đi Làm Vì Tiền',
    detail: 'Meme công sở · Hoạt hình giữa ngực',
    occasions: ['company', 'friends', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'ĐI LÀM VÌ TIỀN',
      accent_colours: ['black', 'orange', 'navy'],
    },
    promptHint:
      'A hilarious cute cartoon tabby cat wearing a striped office necktie holding a briefcase and coffee mug with tired eyebags above bold charcoal text "ĐI LÀM VÌ TIỀN".',
  },
  {
    id: 'printed-25-okay-popart',
    shirtType: 'PRINTED',
    name: 'OKAY Pop-Art',
    detail: 'Graphic Art · Collage giữa ngực',
    occasions: ['friends', 'class', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'OKAY',
      accent_colours: ['red', 'black', 'grey'],
    },
    promptHint:
      'A witty retro pop-art collage featuring oversized distressed red "OKAY" lettering layered with surreal cutout eyes, lips, and a vintage bucket hat.',
  },
  {
    id: 'printed-26-cheems-bonk',
    shirtType: 'PRINTED',
    name: 'Chó Cheems BONK!',
    detail: 'Meme hài · Hoạt hình giữa ngực',
    occasions: ['friends', 'class', 'family'],
    style: 'energetic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'BONK!',
      accent_colours: ['orange', 'yellow', 'black'],
    },
    promptHint:
      'A classic cartoon shiba doge meme illustration of a smug chubby shiba swinging a wooden baseball bat onto a yellow comic impact star above bold orange-and-black text "BONK!".',
  },
  {
    id: 'printed-27-silent-cyber',
    shirtType: 'PRINTED',
    name: 'Cyberpunk Silent',
    detail: 'Graphic Art · Streetwear đỏ đen',
    occasions: ['friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'Silent',
      accent_colours: ['red', 'black', 'white'],
    },
    promptHint:
      'An edgy cyberpunk editorial portrait graphic with sliced eye panels, silver hair, crimson makeup, and red graffiti "Silent" lettering on a dark shirt.',
  },
  {
    id: 'printed-28-stay-rare',
    shirtType: 'PRINTED',
    name: 'STAY RARE Editorial',
    detail: 'Graphic Art · Chữ tím cổ điển',
    occasions: ['friends', 'class', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'STAY RARE',
      accent_colours: ['purple', 'black', 'yellow'],
    },
    promptHint:
      'A streetwear editorial poster reading "STAY RARE" in massive purple block letters behind a low-angle monochrome fashion figure on warm cream paper.',
  },
  {
    id: 'printed-29-no-idea-pigeon',
    shirtType: 'PRINTED',
    name: 'Bồ Câu NO IDEA',
    detail: 'Graphic Art · Risograph hài hước',
    occasions: ['friends', 'class', 'company'],
    style: 'energetic',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'NO IDEA',
      accent_colours: ['blue', 'orange', 'white'],
    },
    promptHint:
      'A bold risograph-style graphic poster featuring an ultramarine blue pigeon standing behind bright orange-red "NO IDEA" block letters on grainy light paper.',
  },
  {
    id: 'printed-30-silly-goose',
    shirtType: 'PRINTED',
    name: 'Ngỗng Ngốc Silly Goose',
    detail: 'Graphic Art · Zine xanh dương',
    occasions: ['friends', 'class', 'family'],
    style: 'cute',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'SILLY GOOSE',
      accent_colours: ['blue', 'white', 'black'],
    },
    promptHint:
      'A playful zine paper-cutout collage featuring monochrome halftone white geese and quirky "DON\'T BE A SILLY GOOSE" typography on royal blue.',
  },
  {
    id: 'printed-31-watch-out',
    shirtType: 'PRINTED',
    name: 'Đèn Giao Thông Watch Out',
    detail: 'Graphic Art · Siêu thực giữa ngực',
    occasions: ['friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'WATCH OUT !',
      accent_colours: ['red', 'yellow', 'green'],
    },
    promptHint:
      'A surreal grainy graphic poster titled "WATCH OUT !" depicting an angled traffic light whose red, amber, and green lenses are glowing human eyeballs.',
  },
  {
    id: 'printed-32-stay-creative',
    shirtType: 'PRINTED',
    name: 'STAY CREATIVE Zine',
    detail: 'Graphic Art · Halftone cổ điển',
    occasions: ['company', 'class', 'friends'],
    style: 'classic',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'STAY CREATIVE',
      accent_colours: ['navy', 'yellow'],
    },
    promptHint:
      'A retro halftone comic-zine poster reading "STAY CREATIVE" in deep navy blue ink with vintage camera and manga-style panels on aged cream paper.',
  },
  {
    id: 'printed-33-dont-blink',
    shirtType: 'PRINTED',
    name: "Don't Blink Punk Zine",
    detail: 'Graphic Art · Collage hồng đen',
    occasions: ['friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: "DON'T BLINK",
      accent_colours: ['pink', 'white', 'black'],
    },
    promptHint:
      'A punk zine collage reading "DON\'T BLINK OR YOU\'LL MISS IT" with a monochrome sunglasses portrait and vivid hot-pink geometric shards on black.',
  },
  {
    id: 'printed-34-broken-prayer',
    shirtType: 'PRINTED',
    name: 'Tượng Cổ Broken Prayer',
    detail: 'Graphic Art · Dark Streetwear',
    occasions: ['friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'photo',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'BROKEN',
      accent_colours: ['red', 'white', 'black'],
    },
    promptHint:
      'A dramatic dark streetwear graphic poster showing a blindfolded classical monochrome sculpture accented by deep crimson washes and editorial "BROKEN" lettering.',
  },
  {
    id: 'printed-35-ukiyoe-wave',
    shirtType: 'PRINTED',
    name: 'Sóng Lớn & Hoa Anh Đào',
    detail: 'Tranh Nhật · Ukiyo-e giữa ngực',
    occasions: ['friends', 'event', 'family'],
    style: 'classic',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['blue', 'red', 'pink'],
    },
    promptHint:
      'A classic Japanese ukiyo-e woodblock print of a crashing indigo ocean wave with Mount Fuji, pink cherry blossoms, stylized clouds, and a crimson sun on cream parchment.',
  },
  {
    id: 'printed-36-neko-toast',
    shirtType: 'PRINTED',
    name: 'Mèo Trắng Cụng Ly',
    detail: 'Tranh Nhật · Retro cam đỏ',
    occasions: ['friends', 'family', 'event'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['orange', 'red', 'white'],
    },
    promptHint:
      'A minimalist retro Japanese poster of a blissful white cat raising a glass drink against a bold vermilion-orange backdrop with vertical white Japanese lettering.',
  },
  {
    id: 'printed-37-neko-sushi',
    shirtType: 'PRINTED',
    name: 'Mèo Đen Ngắm Sushi',
    detail: 'Tranh Nhật · Mực tàu dễ thương',
    occasions: ['friends', 'family', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['black', 'orange', 'red'],
    },
    promptHint:
      'A bold sumi-e ink illustration of an adorable black cat peering closely at salmon nigiri and maki sushi beside a red Japanese hanko seal.',
  },
  {
    id: 'printed-38-street-cart',
    shirtType: 'PRINTED',
    name: 'Quán Mì Mùa Hè Nhật',
    detail: 'Tranh Nhật · Phong cảnh Anime',
    occasions: ['friends', 'family', 'class'],
    style: 'classic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['blue', 'white', 'red'],
    },
    promptHint:
      'An anime-style Japanese summer scenery illustration of a cozy street food cart and bicycle parked on green grass beneath towering white cumulus clouds and a vivid blue sky.',
  },
  {
    id: 'printed-39-cat-noodles',
    shirtType: 'PRINTED',
    name: 'Mèo Húp Mì Cổ Điển',
    detail: 'Tranh Nhật · Khắc gỗ cam đất',
    occasions: ['friends', 'family', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['orange', 'black', 'white'],
    },
    promptHint:
      'A retro woodblock-textured Japanese poster of a wide-eyed black cat eating noodles out of a paw-print bowl against a warm terracotta-orange background.',
  },
  {
    id: 'printed-40-tokyo-walk',
    shirtType: 'PRINTED',
    name: 'Phố Đi Bộ Tokyo',
    detail: 'Tranh Nhật · Nét vẽ đỏ trầm',
    occasions: ['friends', 'company', 'event'],
    style: 'minimal',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'JAPAN',
      accent_colours: ['red', 'black'],
    },
    promptHint:
      'A crisp architectural line-art travel poster titled "JAPAN" in crimson red and charcoal ink depicting pedestrians and cyclists at a charming Tokyo crosswalk.',
  },
  {
    id: 'printed-41-tokyo-rebel',
    shirtType: 'PRINTED',
    name: 'Tokyo Pop-Art',
    detail: 'Tranh Nhật · Cá tính giữa ngực',
    occasions: ['friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['red', 'yellow', 'blue'],
    },
    promptHint:
      'A neo-traditional Japanese pop-art illustration of a stylish woman in red-tinted glasses and patterned kimono against a vivid crimson sun and gold backdrop.',
  },
  {
    id: 'printed-42-kitsune-wave',
    shirtType: 'PRINTED',
    name: 'Cáo Kitsune Lướt Sóng',
    detail: 'Tranh Nhật · Khắc gỗ cổ điển',
    occasions: ['friends', 'family', 'event'],
    style: 'classic',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['orange', 'green', 'red'],
    },
    promptHint:
      'A traditional woodblock illustration of a vibrant orange kitsune fox swimming through swirling sage-green and cream ocean waves with a small red kanji seal.',
  },
  {
    id: 'printed-43-pin-1-phan-tram',
    shirtType: 'PRINTED',
    name: 'Lười Pin Yếu 1%',
    detail: 'Meme hài · Retro giữa ngực',
    occasions: ['company', 'class', 'friends'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'PIN 1%',
      accent_colours: ['red', 'white'],
    },
    promptHint:
      'A witty retro cartoon graphic of an exhausted cute sloth lying flat on top of a glowing red 1% battery icon with sweat drops above bold cream-and-red text "PIN 1%".',
  },
  {
    id: 'printed-44-full-topping',
    shirtType: 'PRINTED',
    name: 'Gấu Trà Sữa Full Topping',
    detail: 'Meme Việt · Dễ thương giữa ngực',
    occasions: ['friends', 'family', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'FULL TOPPING',
      accent_colours: ['orange', 'black'],
    },
    promptHint:
      'A cute retro streetwear illustration of a chubby brown cartoon bear happily hugging a giant boba milk tea cup overflowing with pearls and pudding above bold brown text "FULL TOPPING".',
  },
  {
    id: 'printed-45-koi-yujin',
    shirtType: 'PRINTED',
    name: 'Song Ngư Cá Koi',
    detail: 'Tranh Nhật · Poster cổ điển',
    occasions: ['friends', 'family', 'event'],
    style: 'classic',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'YUJIN',
      accent_colours: ['orange', 'blue', 'red'],
    },
    promptHint:
      'A vintage Japanese poster titled "YUJIN" showing two vibrant orange-and-white koi fish swimming over deep blue mosaic water tiles accented by autumn maple leaves.',
  },
  {
    id: 'printed-46-oni-scooter',
    shirtType: 'PRINTED',
    name: 'Anime Scooter Hồng',
    detail: 'Tranh Nhật · Pop Streetwear',
    occasions: ['friends', 'class', 'event'],
    style: 'energetic',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['pink', 'white', 'black'],
    },
    promptHint:
      'A pop-streetwear Japanese anime illustration of a horned girl riding a retro scooter against a vibrant hot-pink background with bold white katakana lettering.',
  },
  {
    id: 'printed-47-kyoto-night',
    shirtType: 'PRINTED',
    name: 'Nhà Cổ KYOTO',
    detail: 'Tranh Nhật · Tối giản đỏ trắng',
    occasions: ['company', 'friends', 'family'],
    style: 'minimal',
    defaults: {
      image_style: 'hand-drawn',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'KYOTO',
      accent_colours: ['red', 'navy', 'white'],
    },
    promptHint:
      'A clean minimalist Japanese travel poster reading "KYOTO" depicting a traditional wooden townhouse and bicycle split across a crimson sky and clean off-white lower half.',
  },
  {
    id: 'printed-48-oni-hoodie',
    shirtType: 'PRINTED',
    name: 'Oni Xanh Streetwear',
    detail: 'Tranh Nhật · Anime cá tính',
    occasions: ['friends', 'event'],
    style: 'bold',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'no',
      accent_colours: ['red', 'yellow', 'blue'],
    },
    promptHint:
      'A high-impact Japanese streetwear anime illustration of a horned blue-haired oni girl in a dark navy hoodie set against bold yellow kanji and crimson red.',
  },
  {
    id: 'printed-49-ua-gi-vay',
    shirtType: 'PRINTED',
    name: 'Mèo Nghi Ngờ Ủa Gì Vậy?',
    detail: 'Meme hài · Hoạt hình giữa ngực',
    occasions: ['friends', 'company', 'class'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'ỦA GÌ VẬY?',
      accent_colours: ['red', 'black'],
    },
    promptHint:
      'A hilarious expressive cartoon illustration of a fluffy white cat squinting suspiciously at a laptop screen with big floating red question marks above bold black text "ỦA GÌ VẬY?".',
  },
  {
    id: 'printed-50-an-gi-day',
    shirtType: 'PRINTED',
    name: 'Gấu Trúc Ăn Gì Đây?',
    detail: 'Meme Việt · Hoạt hình giữa ngực',
    occasions: ['friends', 'company', 'family'],
    style: 'cute',
    defaults: {
      image_style: 'cartoon',
      print_placement: 'large-centre-chest',
      back_print: 'plain',
      has_text: 'yes',
      text_content: 'ĂN GÌ ĐÂY?',
      accent_colours: ['white', 'yellow', 'red'],
    },
    promptHint:
      'A funny cartoon illustration of a confused chubby panda holding a fork and spoon staring at a colorful spinning wheel of Vietnamese food icons above bold cream text "ĂN GÌ ĐÂY?".',
  },
  {
    id: 'football-01-yellow-blue',
    shirtType: 'FOOTBALL',
    name: 'Vàng phối xanh dương',
    detail: 'Cổ tròn · Bộ áo & quần xanh',
    occasions: ['team'],
    style: 'classic',
    colour: 'yellow',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Phối vai và viền tay tương phản, thân có vân chìm nhẹ.',
      collar: 'round',
    },
    promptHint:
      'Contrast shoulder panels and sleeve cuffs, with subtle tonal texture across the shirt body.',
  },
  {
    id: 'football-02-orange-black',
    shirtType: 'FOOTBALL',
    name: 'Cam phối đen',
    detail: 'Họa tiết vai · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'orange',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Viền cổ, viền tay và mảng sườn tương phản, họa tiết góc cạnh chìm trên thân.',
      collar: 'round',
    },
    promptHint:
      'Contrast collar, cuffs and side panels, with a subtle angular texture across the shirt body.',
  },
  {
    id: 'football-03-teal-yellow',
    shirtType: 'FOOTBALL',
    name: 'Xanh ngọc phối vàng',
    detail: 'Cổ tim · Bộ áo & quần đồng bộ',
    occasions: ['team'],
    style: 'bold',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Vệt loang ở nửa dưới thân áo, điểm nhấn tương phản ở cổ, vai và viền tay.',
      collar: 'v-neck',
    },
    promptHint:
      'Mottled tonal texture on the lower torso, with contrast trim at the V-neck, shoulders and cuffs.',
  },
  {
    id: 'football-04-red-navy',
    shirtType: 'FOOTBALL',
    name: 'Đỏ phối xanh than',
    detail: 'Cổ tròn · Bộ áo & quần xanh than',
    occasions: ['team'],
    style: 'bold',
    colour: 'red',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Thân đỏ họa tiết vân sóng chìm, mảng vai dưới và sườn xanh than viền trắng, bo tay trắng.',
      collar: 'round',
    },
    promptHint:
      'Crimson-red jersey with subtle wavy tonal texture, deep navy patterned under-sleeve and side panels piped in white, white sleeve cuffs, paired with navy shorts.',
  },
  {
    id: 'football-05-white-red',
    shirtType: 'FOOTBALL',
    name: 'Trắng phối đỏ',
    detail: 'Cổ tim · Bộ áo & quần đỏ',
    occasions: ['team', 'class'],
    style: 'classic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Thân trắng lưới hình học mờ, vai chấm bi chuyển sắc đỏ, cổ tim và bo tay đỏ.',
      collar: 'v-neck',
    },
    promptHint:
      'Crisp white football jersey with subtle diamond lattice texture, red halftone-dot shoulder panels, red V-neck trim and cuffs, paired with crimson shorts.',
  },
  {
    id: 'football-06-blue-black',
    shirtType: 'FOOTBALL',
    name: 'Xanh dương phối đen cam',
    detail: 'Cổ tim · Bộ áo & quần đen cam',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Thân xanh dương vân hình học chìm, cổ tim và mảng sườn đen viền cam nổi bật.',
      collar: 'v-neck',
    },
    promptHint:
      'Electric royal-blue jersey with subtle tonal geometric pattern, black-and-orange V-neck collar, jet-black side panels bordered by bright orange stripes, paired with black shorts.',
  },
  {
    id: 'football-07-purple-lavender',
    shirtType: 'FOOTBALL',
    name: 'Tím phối trắng viền tím đậm',
    detail: 'Cổ tròn · Bộ áo & quần tím',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'purple',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo tím họa tiết vân hình học chìm kết hợp mảng vai và hông phối trắng tím đậm.',
    },
    promptHint:
      'Short-sleeve football jersey in lavender purple featuring a subtle tonal geometric crackle texture across the front body, dark purple curved shoulder panels, white and dark purple angled side panels, a dark purple round crew-neck collar, and matching dark purple sleeve cuffs. The matching shorts are solid medium lavender purple with a clean athletic cut and plain hems.',
  },
  {
    id: 'football-08-orange-blue',
    shirtType: 'FOOTBALL',
    name: 'Cam phối viền xanh bích',
    detail: 'Cổ tròn · Bộ áo & quần cam',
    occasions: ['team'],
    style: 'bold',
    colour: 'orange',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo cam họa tiết vân chìm phối mảng vai kem nhạt cùng cổ tròn và bo tay xanh bích.',
    },
    promptHint:
      'Short-sleeve football jersey in vibrant orange featuring a lighter tangerine chest tone with subtle tonal geometric crackle texture, pale cream shoulder panels, white and royal blue angled side panels, a royal blue round crew-neck collar, and royal blue sleeve cuffs. The matching shorts are solid vibrant orange with a clean athletic cut.',
  },
  {
    id: 'football-09-sky-royal-blue',
    shirtType: 'FOOTBALL',
    name: 'Xanh ya chuyển sắc xanh đậm',
    detail: 'Cổ tròn · Bộ áo & quần xanh ya',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', collar: 'round' },
    promptHint:
      'Short-sleeve football jersey with a smooth vertical gradient from sky blue at the chest to deep royal blue toward the hem overlaid with a subtle geometric crackle texture, light grey and white shoulder accents, white and royal blue side panels, a royal blue round crew-neck collar, and royal blue sleeve cuffs. The matching shorts are solid bright sky blue with subtle white side-seam piping.',
  },
  {
    id: 'football-10-teal-orange',
    shirtType: 'FOOTBALL',
    name: 'Xanh ngọc phối cam cát',
    detail: 'Cổ tròn · Bộ áo & quần xanh ngọc',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo xanh ngọc họa tiết vân chìm phối mảng vai hông màu be cam và viền cổ tay cam nổi bật.',
    },
    promptHint:
      'Short-sleeve football jersey in turquoise teal with a subtle tonal geometric crackle texture across the front, warm sand-peach and white shoulder inserts, matching sand-peach and bright orange side panels, an orange round crew-neck collar, and orange sleeve cuffs. The matching shorts are solid turquoise teal with subtle orange side-seam accents.',
  },
  {
    id: 'football-11-white-navy',
    shirtType: 'FOOTBALL',
    name: 'Trắng phối xanh đen',
    detail: 'Cổ tròn · Bộ áo & quần xanh đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo trắng họa tiết chìm góc cạnh phối sọc vai và sườn xanh đen chuyển vạch ngang.',
    },
    promptHint:
      'A short-sleeve white football jersey with a faint tonal angular geometric pattern across the body, trimmed with a navy blue round collar and navy sleeve cuffs. Navy and pale blue angled stripe panels run along the upper sleeves and down the side seams, transitioning into fine horizontal line accents near the underarms and lower hem. The matching shorts are navy blue with wide white side panels decorated with small navy triangles along the upper side and horizontal navy bars at the leg hem.',
  },
  {
    id: 'football-12-pink-navy',
    shirtType: 'FOOTBALL',
    name: 'Hồng phối xanh đen',
    detail: 'Cổ tròn · Bộ áo & quần xanh đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo hồng họa tiết góc cạnh chìm phối cổ, tay và sườn xanh đen kèm sọc trắng năng động.',
    },
    promptHint:
      'A short-sleeve bright pink football jersey patterned with a subtle tonal angular geometric design, finished with a navy blue round collar and matching navy sleeve cuffs. Angled white and navy stripe accents run down the sleeves and side seams, transitioning into fine horizontal navy bars near the underarms and lower hem. The matching shorts are navy blue with wide pink side panels featuring small white triangular motifs above horizontal navy stripes.',
  },
  {
    id: 'football-13-sky-red',
    shirtType: 'FOOTBALL',
    name: 'Xanh ya phối đỏ',
    detail: 'Cổ tròn · Bộ áo & quần xanh ya',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo xanh ya họa tiết góc cạnh chìm phối cổ, viền tay và mảng sườn đỏ trắng nổi bật.',
    },
    promptHint:
      'A short-sleeve sky blue football jersey with a subtle tonal angular geometric texture, accented by a bright red round collar and matching red sleeve cuffs. White and red angled stripes trim the sleeves and flow down the red side panels, breaking into horizontal bar lines under the arms and along the lower hem. The matching shorts are sky blue with wide red side panels showing small white geometric motifs above horizontal stripes.',
  },
  {
    id: 'football-14-yellow-green',
    shirtType: 'FOOTBALL',
    name: 'Vàng phối xanh lá',
    detail: 'Cổ tim · Bộ áo vàng quần xanh lá',
    occasions: ['team'],
    style: 'energetic',
    colour: 'yellow',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo vàng họa tiết lưới chéo mờ kết hợp vai chấm bi xanh lá và sọc hông quần chuyển sắc.',
    },
    promptHint:
      'A bright yellow short-sleeve football jersey featuring a subtle tonal diagonal crosshatch grid pattern across the upper and middle chest that gradually fades toward the lower torso. It has a dark forest green V-neck collar, matching dark green dotted halftone mesh panels across both shoulders, thin dark green side-seam piping, and solid dark green sleeve cuffs. The matching shorts are solid dark forest green with a yellow dotted halftone gradient along the outer sides transitioning into a solid yellow vertical panel.',
  },
  {
    id: 'football-15-royal-blue-white',
    shirtType: 'FOOTBALL',
    name: 'Xanh bích phối trắng',
    detail: 'Cổ tim · Bộ áo & quần xanh bích',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xanh bích họa tiết lưới chéo mờ kết hợp vai chấm bi trắng và sọc hông quần chuyển sắc.',
    },
    promptHint:
      'A royal blue short-sleeve football jersey featuring a subtle dark tonal diagonal crosshatch grid pattern over the chest that fades toward the hem. It is accented with a crisp white V-neck collar, white dotted halftone panels over both shoulders, and solid white cuffs on the short sleeves. The matching royal blue shorts feature a white dotted halftone gradient down each outer side that transitions into a clean white vertical stripe.',
  },
  {
    id: 'football-16-sky-black',
    shirtType: 'FOOTBALL',
    name: 'Xanh ya phối đen',
    detail: 'Cổ tim · Bộ áo xanh ya quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xanh ya họa tiết lưới chéo mờ kết hợp vai chấm bi đen và sọc hông quần chuyển sắc.',
    },
    promptHint:
      'A vibrant sky-blue short-sleeve football jersey patterned with a tonal diagonal crosshatch grid across the front chest that gradually fades out toward the bottom. It features a black V-neck collar, black dotted halftone graphic panels across the shoulders, thin black side-seam trim, and solid black sleeve cuffs. The matching shorts are solid black with a sky-blue dotted halftone gradient along the outer thighs merging into a solid sky-blue vertical side panel.',
  },
  {
    id: 'football-17-purple-navy',
    shirtType: 'FOOTBALL',
    name: 'Tím môn phối xanh đen',
    detail: 'Cổ tim · Bộ áo tím quần xanh đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'purple',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo tím môn họa tiết lưới chéo mờ kết hợp vai chấm bi xanh đen và sọc hông quần chuyển sắc.',
    },
    promptHint:
      'A lavender-purple short-sleeve football jersey with a subtle darker diagonal crosshatch grid across the upper torso fading smoothly into solid purple near the waist. It includes a deep navy V-neck collar, navy dotted halftone shoulder accents, thin navy side-seam strips, and solid navy sleeve cuffs. The matching deep navy shorts feature a lavender-purple dotted halftone gradient on the outer sides transitioning into a solid lavender vertical stripe.',
  },
  {
    id: 'football-18-beige-black',
    shirtType: 'FOOTBALL',
    name: 'Vàng be phối đen',
    detail: 'Cổ tim · Bộ áo vàng be quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo vàng be họa tiết lưới chéo mờ kết hợp vai chấm bi đen và sọc hông quần chuyển sắc.',
    },
    promptHint:
      'A warm cream-beige short-sleeve football jersey accented with a subtle tonal diagonal crosshatch grid over the chest that softly fades out toward the bottom. It features a black V-neck collar, black dotted halftone shoulder panels, thin black side-seam trim, and solid black sleeve cuffs. The matching black shorts feature a cream-beige dotted halftone gradient down the outer sides merging into a solid cream-beige vertical stripe.',
  },
  {
    id: 'football-19-navy-white',
    shirtType: 'FOOTBALL',
    name: 'Xanh dương phối trắng',
    detail: 'Cổ tròn · Bộ áo & quần xanh dương',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'navy',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo xanh dương phối sọc hông trắng và họa tiết vệt cọ hiện đại ở hai bên tay.',
    },
    promptHint:
      'A deep royal-navy football jersey with a subtle tonal woven texture across the body, a crisp white ribbed round crew-neck collar, and broad white curved side panels running from underarm to hem. Its short raglan sleeves showcase an energetic cobalt-blue and navy abstract brushstroke graphic framed by a diagonal white shoulder stripe and thin white cuff trim. The matching deep royal-navy shorts feature cobalt-blue abstract patterned outer side panels topped with a diagonal white accent wedge.',
  },
  {
    id: 'football-20-beige-maroon',
    shirtType: 'FOOTBALL',
    name: 'Vàng be phối đỏ đô',
    detail: 'Cổ tròn · Bộ áo vàng be quần đỏ đô',
    occasions: ['team'],
    style: 'bold',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo vàng be vân sóng chìm kết hợp họa tiết vệt cọ cam ở tay và sọc hông đỏ đô.',
    },
    promptHint:
      'A warm cream-beige football jersey with a subtle tonal swirling wave texture across the torso, a soft peach-orange ribbed round crew-neck collar, and deep maroon side panels curving down both sides. Its short raglan sleeves display an orange-and-cream abstract brushstroke graphic topped with a diagonal maroon shoulder stripe and thin maroon cuff piping. The matching solid deep maroon shorts feature orange-and-maroon abstract patterned outer side panels accented with a diagonal orange wedge near the upper hip.',
  },
  {
    id: 'football-21-royal-blue-yellow',
    shirtType: 'FOOTBALL',
    name: 'Xanh bích phối vàng',
    detail: 'Cổ tròn · Bộ áo & quần xanh bích',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo xanh bích họa tiết chìm tinh tế phối tay áo vệt màu vàng trắng nổi bật.',
    },
    promptHint:
      'Royal blue short-sleeve football jersey with a subtle tonal jacquard body pattern, yellow-trimmed round collar, white diagonal shoulder stripes, white side panels, and yellow-and-white brushstroke graphics on the sleeves. Matched with royal blue shorts featuring yellow-and-blue patterned side panels and a small white accent near the hip.',
  },
  {
    id: 'football-22-lime-dark-green',
    shirtType: 'FOOTBALL',
    name: 'Xanh cốm phối rêu',
    detail: 'Cổ tròn · Bộ áo & quần xanh rêu',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo xanh cốm dệt họa tiết chìm cùng tay áo phối vệt trắng xanh trẻ trung.',
    },
    promptHint:
      'Lime green short-sleeve football jersey featuring a subtle tonal jacquard torso pattern, matching lime round collar with dark green rear trim, dark forest green diagonal shoulder stripes, dark green side panels and sleeve cuffs, and white-and-lime brushstroke sleeve graphics. Paired with dark forest green shorts detailed with lime-and-green patterned side panels and a small white upper side accent.',
  },
  {
    id: 'football-23-gray-orange',
    shirtType: 'FOOTBALL',
    name: 'Xám phối cam',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'grey',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Thân áo xám in chìm họa tiết kiến trúc phối sườn đen và đường cắt cam mạnh mẽ.',
    },
    promptHint:
      'Medium gray short-sleeve football jersey featuring a subtle tonal architectural graphic across the lower front, a layered V-neck collar trimmed in black and bright orange, raglan sleeves with small orange cuff triangles, and textured black side panels accented by sharp orange piping and lower flares. Matched with black shorts featuring bright orange and gray angular side panels near the hem.',
  },
  {
    id: 'football-24-peach-black',
    shirtType: 'FOOTBALL',
    name: 'Hồng cam phối đen',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Thân áo hồng đào in chìm họa tiết kiến trúc kết hợp sườn đen và viền cam cá tính.',
    },
    promptHint:
      'Peach-pink short-sleeve football jersey featuring a subtle tonal architectural graphic across the lower front, a layered V-neck collar trimmed in black and vibrant orange, raglan sleeves with small orange cuff accents, and textured black side panels edged with sharp orange piping and lower flares. Paired with black shorts accented by vibrant orange and tonal angular side panels at the lower sides.',
  },
  {
    id: 'football-25-lime-forest',
    shirtType: 'FOOTBALL',
    name: 'Xanh cốm phối xanh rêu',
    detail: 'Cổ chữ V · Bộ áo & quần xanh rêu',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết hình học chìm ở thân dưới kết hợp mảng phối sườn xanh rêu đậm viền trắng.',
    },
    promptHint:
      'Lime-green short-sleeve football jersey featuring a subtle tonal geometric shattered-line graphic fading across the lower front panel. It has a stylized V-neck collar with a dark forest-green back rib and white front trim, angled white accents on the outer sleeves and cuffs, and dark forest-green side panels bordered by crisp white piping. Matching dark forest-green football shorts have angled white-and-lime triangular inserts at the lower outer leg hems.',
  },
  {
    id: 'football-26-white-maroon',
    shirtType: 'FOOTBALL',
    name: 'Trắng phối đỏ đô',
    detail: 'Cổ chữ V · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Thân áo trắng có họa tiết hình học xám nhạt ở vạt dưới kết hợp mảng sườn đỏ đô và vai đen.',
    },
    promptHint:
      'Crisp white short-sleeve football jersey featuring a light-gray tonal geometric shattered-line graphic across the lower front torso. It has a stylized V-neck collar with a deep maroon back rib and white front edges, black angled inserts on the sleeves and cuffs, and deep maroon side panels tapering into black lower-hem accents. Matching black football shorts include angled white-and-maroon triangular side inserts near the outer leg hems.',
  },
  {
    id: 'football-27-lime-navy',
    shirtType: 'FOOTBALL',
    name: 'Xanh chuối phối xanh navy',
    detail: 'Cổ tròn · Bộ áo & quần xanh navy',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo xanh chuối họa tiết loang chìm phối mảng tay và sườn xanh navy đậm.',
    },
    promptHint:
      'Bright lime-green short-sleeve football jersey featuring a tonal mottled organic graphic across the front and thin dark-navy vertical seam piping along the torso. It has a round dark-navy patterned collar, raglan sleeves with dark-navy cuffs, and dark-navy patterned panels running along the underarms and lower sides. Matching deep navy-blue football shorts feature angled lime-green textured triangular inserts at the lower outer leg hems.',
  },
  {
    id: 'football-28-white-forest',
    shirtType: 'FOOTBALL',
    name: 'Trắng phối xanh rêu',
    detail: 'Cổ tròn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'classic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo trắng họa tiết loang xám nhạt phối mảng tay và sườn xanh rêu đậm.',
    },
    promptHint:
      'White short-sleeve football jersey with a subtle light-gray tonal mottled graphic across the front and thin black vertical seam piping along the torso. It features a round dark forest-green patterned collar, raglan sleeves with black cuffs, and dark forest-green patterned panels along the underarms and lower sides. Matching black football shorts include angled dark forest-green textured side inserts finished with white trim at the outer leg hems.',
  },
  {
    id: 'football-29-pink-navy',
    shirtType: 'FOOTBALL',
    name: 'Hồng phối xanh navy',
    detail: 'Cổ tròn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo hồng họa tiết loang chìm phối mảng tay xanh navy đậm và viền đen.',
    },
    promptHint:
      'Pink short-sleeve football jersey with a tonal mottled organic texture on the front torso and thin dark vertical seam piping. It has a round dark-navy patterned collar, raglan sleeves with black cuffs, and dark-navy patterned panels along the underarms and lower sides. Matching black football shorts feature angled pink textured triangular side inserts with blue trim at the lower outer hems.',
  },
  {
    id: 'football-30-beige-burgundy',
    shirtType: 'FOOTBALL',
    name: 'Kem phối đỏ nâu',
    detail: 'Cổ tròn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'classic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description: 'Thân áo màu kem họa tiết loang chìm phối mảng tay và sườn đỏ nâu đậm.',
    },
    promptHint:
      'Warm beige short-sleeve football jersey featuring a tonal mottled organic graphic across the front and thin black vertical seam piping along the torso. It has a round dark rust-burgundy patterned collar, raglan sleeves with black cuffs, and dark rust-burgundy patterned inserts along the underarms and lower sides. Matching black football shorts feature angled dark rust-burgundy textured side panels finished with beige trim at the outer leg hems.',
  },
  {
    id: 'football-31-blue-black',
    shirtType: 'FOOTBALL',
    name: 'Xanh bích phối đen',
    detail: 'Cổ tròn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân áo xanh bích nổi bật với họa tiết loang trừu tượng cùng đường viền trắng chạy dọc thân và vai.',
    },
    promptHint:
      'A royal blue short-sleeve football jersey featuring tonal abstract organic wave graphics across the lower front torso, dark navy textured shoulder and underarm panels, a round crew collar with dark navy trim, white curved piping along the raglan seams and side seams, and white sleeve cuffs and lower side hem accents. Paired with black athletic shorts featuring matching blue abstract-patterned triangular side inserts bordered by crisp white bottom piping.',
  },
  {
    id: 'football-32-green-black',
    shirtType: 'FOOTBALL',
    name: 'Xanh rêu phối đen',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xanh rêu với họa tiết vệt cọ kem vàng chạy dọc cầu vai tay áo và hoa văn chìm ở thân dưới.',
    },
    promptHint:
      'A deep forest green short-sleeve football jersey with a subtle tonal distressed graphic on the lower front, a V-neck collar accented with black side-neck panels, and abstract cream-gold and green splatter patterns accented by a thin cream stripe down the raglan shoulders and sleeves, finished with black-and-cream sleeve cuffs and black lower side gussets. Paired with black athletic shorts featuring a dark green and cream angled corner insert along the lower side hem.',
  },
  {
    id: 'football-33-beige-navy',
    shirtType: 'FOOTBALL',
    name: 'Kem be phối xanh đậm',
    detail: 'Cổ tim · Bộ áo & quần xanh đậm',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo màu be kem kết hợp họa tiết vệt cọ xanh dương trên vai tay áo và hoa văn chìm ở thân dưới.',
    },
    promptHint:
      'A beige-cream short-sleeve football jersey featuring tonal distressed geometric graphics across the lower front torso, a V-neck collar with dark navy side and back trim, and royal blue and golden-tan abstract splatter patterns with a blue stripe running down the shoulders and sleeves, finished with royal blue cuffs and dark navy lower side panels. Paired with dark navy shorts featuring a beige and light blue angled corner accent at the lower side hem.',
  },
  {
    id: 'football-34-blue-pink',
    shirtType: 'FOOTBALL',
    name: 'Xanh ya phối hồng trắng',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xanh ya nổi bật với họa tiết vệt cọ hồng trắng trên vai áo và hoa văn trừu tượng ở thân dưới.',
    },
    promptHint:
      'A vibrant royal blue short-sleeve football jersey with light blue distressed abstract graphics across the lower front, a V-neck collar accented with white side-neck panels, and pastel pink and light blue splatter details with a thin pink stripe along the raglan shoulders and sleeves, finished with white-and-pink cuffs and white lower side gussets. Paired with black athletic shorts featuring a blue and pastel pink angled corner insert at the lower side hem.',
  },
  {
    id: 'football-35-white-pink',
    shirtType: 'FOOTBALL',
    name: 'Trắng phối hồng đen',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo trắng thanh lịch với hoa văn chìm xám nhạt ở thân dưới kết hợp họa tiết vệt cọ hồng cam trên vai và viền đen.',
    },
    promptHint:
      'A crisp white short-sleeve football jersey featuring light grey tonal distressed graphics on the lower front, a V-neck collar with black side-neck trim, and soft coral-pink abstract splatter patterns with a thin coral stripe along the raglan shoulders and sleeves, finished with black-and-coral sleeve cuffs and black lower side gussets. Paired with black athletic shorts featuring a white and coral-pink angled corner insert at the lower side hem.',
  },
  {
    id: 'football-36-blue-pink',
    shirtType: 'FOOTBALL',
    name: 'Xanh ya phối hồng',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xanh ya phủ họa tiết vệt sơn trắng xanh nổi bật ở thân dưới và cầu vai kết hợp cổ và bo tay màu hồng pastel.',
    },
    promptHint:
      'A vibrant royal blue short-sleeve football jersey covered with light blue and white distressed brushstroke graphics across the lower front and upper back shoulder yoke, finished with a pastel pink ribbed V-neck collar, pink shoulder piping, wide pastel pink sleeve cuffs, and pink lower side hem accents. Paired with black athletic shorts accented by bright blue angled side flares near the bottom hem.',
  },
  {
    id: 'football-37-beige-blue',
    shirtType: 'FOOTBALL',
    name: 'Vàng be phối xanh bích',
    detail: 'Cổ tim · Bộ áo be & quần xanh',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết vệt xước loang xanh bích và xám trên nền áo vàng be thanh lịch.',
    },
    promptHint:
      'Warm cream-beige short-sleeve football jersey featuring distressed royal blue and light grey brushstroke graphics across the lower front and upper shoulders, complemented by a royal blue V-neck collar trim, blue shoulder accents, blue sleeve bands, and blue lower-side panels. Paired with solid royal blue football shorts detailed with cream-beige diagonal flare panels at the outer leg hems.',
  },
  {
    id: 'football-38-blue-yellow',
    shirtType: 'FOOTBALL',
    name: 'Xanh bích phối vàng đen',
    detail: 'Cổ tim · Bộ áo xanh & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết vệt cọ loang vàng rực và xám trên nền áo xanh bích phối viền đen.',
    },
    promptHint:
      'Royal blue short-sleeve football jersey decorated with bright yellow and grey distressed brushstroke graphics across the lower torso and shoulders, finished with a black V-neck collar, black shoulder accents, black sleeve bands, and black lower-side triangular panels. Paired with solid black football shorts featuring royal blue diagonal flare panels along the outer leg hems.',
  },
  {
    id: 'football-39-green-mint',
    shirtType: 'FOOTBALL',
    name: 'Xanh rêu phối xanh ngọc',
    detail: 'Cổ tim · Bộ áo & quần xanh rêu',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết vệt xước loang xanh ngọc trên nền áo xanh rêu đậm đồng bộ từ áo đến quần.',
    },
    promptHint:
      'Deep forest green short-sleeve football jersey featuring mint green and tonal green distressed brushstroke graphics across the lower body and shoulders, accented with a mint green V-neck collar trim, mint shoulder accents, mint sleeve bands, and mint lower-side panels. Paired with matching dark forest green football shorts featuring mint green diagonal flare panels at the outer leg hems.',
  },
  {
    id: 'football-40-pink-navy',
    shirtType: 'FOOTBALL',
    name: 'Hồng phấn phối xanh than',
    detail: 'Cổ tim · Bộ áo hồng & quần xanh than',
    occasions: ['team', 'class'],
    style: 'classic',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Thân áo hồng phấn dệt vân chìm nhẹ kết hợp bo cổ và tay áo họa tiết hình học xanh than.',
    },
    promptHint:
      'Dusty pastel pink short-sleeve football jersey featuring a subtle tonal textured pattern across the front body, finished with a dark navy V-neck collar and sleeve cuffs woven with an intricate blue geometric zigzag border, navy shoulder-collar inserts, and dark navy lower-side panels. Paired with solid dark navy football shorts accented by matching geometric-patterned trim bands along the outer lower leg hems.',
  },
  {
    id: 'football-41-beige-black',
    shirtType: 'FOOTBALL',
    name: 'Be phối đen cam đất',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'classic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết in chìm tông be kết hợp viền cổ và tay áo hoa văn đen cam đất cùng mảng sườn đen.',
    },
    promptHint:
      'A warm beige short-sleeve football jersey featuring a tonal abstract textured pattern across the front body with solid beige raglan sleeves and back. It has a V-neck collar trimmed with a black and burnt-orange geometric zigzag pattern, black triangular shoulder inserts, matching geometric sleeve cuffs, and black lower side panels. The matching black shorts feature curved side seams and matching black-and-orange geometric triangular trim at the bottom hem corners.',
  },
  {
    id: 'football-42-orange-black',
    shirtType: 'FOOTBALL',
    name: 'Cam phối đen xanh',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'orange',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết in chìm toàn thân cam kết hợp mảng đồ họa xanh dương bên sườn trái và viền tay áo.',
    },
    promptHint:
      'A vibrant orange short-sleeve football jersey with an all-over tonal organic pattern on the front and upper shoulders, paired with a solid orange back. It features a V-neck collar with a black outer band and bright blue inner trim, blue-and-orange patterned sleeve cuffs edged with black piping, and a graphic blue-and-black accent running down the lower left side panel. The matching black shorts are solid black with an angled orange triangular side insert at the lower hem.',
  },
  {
    id: 'football-43-yellow-navy',
    shirtType: 'FOOTBALL',
    name: 'Vàng phối xanh than',
    detail: 'Cổ tim · Bộ áo & quần xanh than',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'yellow',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết in chìm nền vàng rực kết hợp viền cổ xanh than phối xanh dương và mảng đồ họa sườn trái.',
    },
    promptHint:
      'A bright yellow short-sleeve football jersey with an all-over tonal abstract textured pattern across the front and shoulder panels, paired with a solid yellow back. It features a V-neck collar with a dark navy outer band and royal blue inner V-trim, patterned blue-and-yellow sleeve cuffs edged with navy piping, and a graphic blue-and-navy accent along the lower left side panel. The matching dark navy shorts feature an angled bright yellow triangular insert at the lower outer hem.',
  },
  {
    id: 'football-44-royal-orange',
    shirtType: 'FOOTBALL',
    name: 'Xanh dương phối cam trắng',
    detail: 'Cổ tim · Bộ áo & quần xanh dương',
    occasions: ['team'],
    style: 'bold',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết in chìm xanh dương kết hợp cổ cam viền trắng và mảng đồ họa trắng cam bên sườn.',
    },
    promptHint:
      'A deep royal blue short-sleeve football jersey featuring a tonal abstract organic pattern across the front and shoulders, with a solid royal blue back. It has a V-neck collar with a bright orange outer band and crisp white inner V-trim, white-and-blue patterned sleeve cuffs finished with orange piping, and a white-and-orange graphic accent along the lower left side seam. The matching royal blue shorts feature an angled orange triangular side insert near the hem.',
  },
  {
    id: 'football-45-red-black',
    shirtType: 'FOOTBALL',
    name: 'Đỏ phối đen trắng',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'red',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết in chìm nền đỏ kết hợp cổ đen viền trắng và mảng đồ họa trắng đen dọc sườn trái.',
    },
    promptHint:
      'A vivid red short-sleeve football jersey with an all-over tonal abstract pattern on the front torso and shoulders, contrasted by a solid red back. It features a V-neck collar with a black outer band and white inner V-trim, red-and-white patterned sleeve cuffs edged with black piping, and a white-and-black graphic splash down the lower left side panel. The matching black shorts feature an angled red triangular side insert at the lower hem.',
  },
  {
    id: 'football-46-tan-black',
    shirtType: 'FOOTBALL',
    name: 'Cà rốt phối đen xanh',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'classic',
    colour: 'orange',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Họa tiết in chìm tông cam cát nhạt kết hợp cổ đen viền xanh dương và mảng đồ họa sườn trái.',
    },
    promptHint:
      'A light warm tan short-sleeve football jersey with an all-over tonal organic textured pattern across the front and shoulders, paired with a solid tan back. It features a V-neck collar with a black outer band and bright blue inner V-trim, blue-and-tan patterned sleeve cuffs edged with black piping, and a graphic blue-and-black accent along the lower left side panel. The matching black shorts feature an angled light tan triangular insert at the lower outer hem.',
  },
  {
    id: 'football-47-white-red-black',
    shirtType: 'FOOTBALL',
    name: 'Trắng họa tiết phối đỏ đen',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Thân trước và vai áo phủ họa tiết loang xám trắng trừu tượng kết hợp mảng sườn và viền tay phối họa tiết đỏ đen nổi bật.',
    },
    promptHint:
      'White short-sleeve raglan football jersey featuring a subtle light-grey distressed camouflage-style graphic pattern across the chest and upper shoulders, paired with a plain white back and lower sleeves. It has a black V-neck collar with red inner trim at the front point, red-and-black patterned sleeve cuff bands, and dynamic red-and-black graphic side panels tapering toward the hem. The matching shorts are solid black with angled white triangular side flares at the lower outer hem.',
  },
  {
    id: 'football-48-beige-orange-black',
    shirtType: 'FOOTBALL',
    name: 'Be phối cam đen',
    detail: 'Cổ tim · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Thân trước và vai áo có họa tiết loang màu be đậm nhạt kết hợp mảng sườn và viền tay phối họa tiết cam đen.',
    },
    promptHint:
      'Beige short-sleeve raglan football jersey featuring a tonal sand-and-cream distressed abstract pattern across the front body and upper shoulders, paired with a solid beige back and sleeves. It is detailed with a black V-neck collar accented by bright orange trim at the front V point, orange-and-black patterned cuff bands on the sleeves, and textured orange-and-black side inserts along the lower flanks. The matching shorts are solid black with angled beige triangular side panels along the outer hems.',
  },
  {
    id: 'football-49-pink-dark-green',
    shirtType: 'FOOTBALL',
    name: 'Hồng phối xanh rêu',
    detail: 'Cổ tim · Bộ áo & quần xanh rêu',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo hồng phấn phủ họa tiết hình học góc cạnh đồng màu kết hợp dải vai hoa văn đan chéo và mảng sườn xanh rêu đậm.',
    },
    promptHint:
      'Salmon-pink short-sleeve football jersey covered in a tonal geometric angular shard pattern across the front and sleeves, paired with a solid pink back panel. It features a pink V-neck collar with a dark forest-green V-shaped front insert, dark green-and-white geometric patterned trim across the shoulders and sleeve cuffs, and solid dark forest-green underarm and side panels. The matching shorts are solid dark forest-green finished with matching geometric patterned piping along the leg hems.',
  },
  {
    id: 'football-50-red-blue-navy',
    shirtType: 'FOOTBALL',
    name: 'Đỏ phối xanh bích',
    detail: 'Cổ tim · Bộ áo & quần xanh than',
    occasions: ['team'],
    style: 'energetic',
    colour: 'red',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo đỏ tươi phủ họa tiết hình học góc cạnh chìm kết hợp dải vai hoa văn và mảng sườn xanh dương nổi bật.',
    },
    promptHint:
      'Bright red short-sleeve football jersey featuring a subtle tonal geometric angular pattern across the front and sleeves with a solid red back. It is accented by a red V-neck collar with a bright sky-blue front V insert, sky-blue geometric patterned shoulder bands and cuff trims, and solid sky-blue underarm and side panels. The matching shorts are solid dark navy blue with subtle geometric patterned trim along the bottom leg hems.',
  },
  {
    id: 'volleyball-01-teal-cream',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc chuyển kem',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A dark-to-light gradient down the shirt body, with slim contrast details near the shoulders and sides.',
  },
  {
    id: 'volleyball-02-crimson-black',
    shirtType: 'VOLLEYBALL',
    name: 'Đỏ chuyển sắc',
    detail: 'Form nữ · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'red',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A tonal gradient through the shirt body, with subtle vertical lines and slim light panels on the sides.',
  },
  {
    id: 'volleyball-03-cream-orange',
    shirtType: 'VOLLEYBALL',
    name: 'Kem phối cam',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'classic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Thân áo sáng, phối mảng màu ở vai, tay và sườn, viền cổ và tay áo tương phản.',
      sleeve: 'short',
    },
    promptHint:
      'A light body with colour-blocked raglan sleeves and side panels, plus contrasting neck and sleeve trim.',
  },
  {
    id: 'volleyball-04-white-cyan',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng sóng vai xanh',
    detail: 'Form nữ · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'minimal',
    colour: 'white',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Thân trắng cổ tim thanh lịch, họa tiết đường sóng xanh ngọc và cam san hô ở vai và sườn.',
      sleeve: 'short',
    },
    promptHint:
      'Crisp white short-sleeve V-neck volleyball jersey with delicate cyan-blue and coral topographic wave lines across the shoulders and lower side seams, paired with fitted black shorts.',
  },
  {
    id: 'volleyball-05-sky-geo',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh da trời hình học',
    detail: 'Tay ngắn · Bộ áo & quần navy',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'diagonal-stripes', sleeve: 'short' },
    promptHint:
      'Sky-blue and icy-white volleyball jersey with bold angled diagonal geometric blocks and parallel speed lines across the chest, cyan V-neck, paired with navy-black shorts.',
  },
  {
    id: 'volleyball-06-yellow-blue',
    shirtType: 'VOLLEYBALL',
    name: 'Vàng xanh tia chớp',
    detail: 'Form nữ · Bộ áo & quần đen',
    occasions: ['team', 'event'],
    style: 'bold',
    colour: 'yellow',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Energetic yellow, white and royal-blue brushed-motion gradient volleyball jersey with asymmetric royal-blue and yellow sleeves, white inner V-neck, paired with black shorts.',
  },
  {
    id: 'volleyball-07-charcoal-yellow',
    shirtType: 'VOLLEYBALL',
    name: 'Vàng phối xám đen',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'yellow',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A short-sleeve volleyball jersey featuring a smooth gradient from dark charcoal grey across the upper chest down to vibrant golden yellow on the lower torso, overlaid with a fine geometric honeycomb mesh pattern at the transition. It has a crisp white-trimmed V-neck collar, dark charcoal raglan shoulders with bright yellow diagonal accents at the collar and sleeve cuffs, and charcoal side panels. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-08-mint-black',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc phối đen',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'teal',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ngọc họa tiết vệt chéo đa sắc kết hợp vai phối hồng phấn và vàng.',
    },
    promptHint:
      'A short-sleeve mint-turquoise volleyball jersey featuring dynamic overlapping diagonal shards and speed-line graphics in pale aqua, white, and subtle yellow across the front torso, while the back remains solid mint. It has a pastel pink-trimmed V-neck collar, mint sleeves, and pastel pink and yellow triangular accents along the front shoulder seams. Paired with black athletic shorts featuring matching mint-turquoise side panels on the lower legs.',
  },
  {
    id: 'volleyball-09-white-red-blue',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối đỏ xanh',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo trắng kem với họa tiết sọc chéo đỏ cam và xanh dương nổi bật ở thân dưới.',
    },
    promptHint:
      'A short-sleeve off-white volleyball jersey with a V-neck collar edged in thin blue piping and flanked by bright orange-red shoulder panels. The lower torso features an energetic geometric graphic of diagonal hatched stripes and jagged shards in sky blue and orange-red, accented with thin red vertical piping along the chest seams and subtle red and blue sleeve cuff details. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-10-royal-red-white',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh bích phối đỏ trắng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'blue',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh bích nổi bật với dải sọc dọc chuyển sắc trắng đỏ ngang ngực và vai phối đỏ.',
    },
    promptHint:
      'A short-sleeve royal blue volleyball jersey highlighted by a wide central chest band of vertical striped lines fading from crisp white into vivid red and deep burgundy against the blue body. It features a royal blue V-neck collar with bright red shoulder yokes and solid royal blue sleeves. Paired with black athletic shorts accented by triangular royal blue panels on the lower outer sides.',
  },
  {
    id: 'volleyball-11-white-pink-blue',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối hồng xanh',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo trắng với dải sọc dọc chuyển sắc hồng phấn sang xanh da trời ngang ngực.',
    },
    promptHint:
      'A short-sleeve white volleyball jersey featuring a central chest graphic of vertical striped bars transitioning smoothly from bright pink at the top into vibrant sky blue before fading into the white lower torso. It has a white V-neck collar accented with bright sky-blue shoulder panels and clean white short sleeves. Paired with black athletic shorts featuring triangular white accents on the lower outer legs.',
  },
  {
    id: 'volleyball-12-navy-red',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh đen phối đỏ',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần xanh đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'navy',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh đen phối mảng hình học sắc nét màu đỏ đô và họa tiết nét xước ở ngực.',
    },
    promptHint:
      'A short-sleeve dark navy volleyball jersey featuring bold geometric diagonal blocks and layered crimson-red facets sweeping across the chest and raglan sleeves, accented by fine red scratch-line textures on the upper chest and shoulders. The back is solid dark navy with matching red geometric sleeves, a dark navy V-neck collar with subtle red inner trim, and small red triangular inserts at the lower side hems. Paired with matching dark navy athletic shorts detailed with red triangular side-hem inserts.',
  },
  {
    id: 'volleyball-13-mint-navy',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc phối xanh đen',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'classic',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ngọc dệt họa tiết hình học chìm kết hợp cổ tim và viền tay xanh đen.',
    },
    promptHint:
      'A short-sleeve pastel mint-green volleyball jersey featuring a subtle tonal geometric lattice pattern woven across the front torso alongside deeper aqua-mint side panels and sleeves. It is detailed with a dark navy V-neck collar, thin navy piping along the shoulder seams, and sleeve cuffs finished with white stripes and dark navy patterned bands. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-14-sky-navy-yellow',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ya phối navy vàng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'blue',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ya phối vai xanh đen, viền cổ và bo tay vàng nổi bật cùng sườn áo tối màu.',
    },
    promptHint:
      'Short-sleeve sky blue volleyball jersey with a subtle tonal geometric weave, a bright yellow V-neck collar, and dark navy blue sleeves accented with thin white stripes and yellow patterned cuffs. Dark navy curved side panels taper along the waist with small yellow underarm highlights. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-15-aqua-white-cyan',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc chuyển sắc',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Short-sleeve volleyball jersey featuring a smooth gradient transitioning from pale mint-white on the upper chest to vibrant turquoise-cyan at the lower torso, paired with an asymmetric sleeve design of bright cyan on the right sleeve and pale aqua on the left sleeve. It has a cyan V-neck collar with a white inner insert and dark teal side panels edged with crisp white piping. Paired with black athletic shorts accented by cyan triangular side panels at the outer hems.',
  },
  {
    id: 'volleyball-16-sky-blue',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh lam chuyển sắc',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'blue',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Short-sleeve volleyball jersey with a smooth gradient from pale ice-blue at the chest to medium sky blue at the hem on the front, and a solid medium blue back. It features asymmetric raglan sleeves with deeper cobalt blue on the right sleeve and light sky blue on the left sleeve, a blue V-neck collar with a white inner insert, and navy side panels outlined with thin white piping. Paired with solid black shorts featuring subtle blue side hem accents.',
  },
  {
    id: 'volleyball-17-cream-navy-red',
    shirtType: 'VOLLEYBALL',
    name: 'Kem phối xanh than đỏ',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'diagonal-stripes', sleeve: 'short' },
    promptHint:
      'Short-sleeve cream volleyball jersey featuring dark navy raglan sleeves, a solid navy upper back, and a navy V-neck collar with a bright red inner V-insert. The front chest displays a dynamic pattern of angled diagonal geometric stripes fading smoothly from navy into the cream lower torso, complemented by pointed cream sleeve flares and red side panels under the arms. Paired with plain solid black athletic shorts.',
  },
  {
    id: 'volleyball-18-pink-navy',
    shirtType: 'VOLLEYBALL',
    name: 'Hồng phối xanh than',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'pink',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Short-sleeve volleyball jersey featuring a smooth vertical gradient from vibrant magenta-pink across the upper chest to deep navy blue at the lower torso and hem. It has an asymmetric sleeve design with a dark navy right sleeve and a bright magenta-pink left sleeve, a navy V-neck collar with a white inner insert, and dark navy side panels edged with thin white piping. Paired with black athletic shorts with dark navy side hem panels.',
  },
  {
    id: 'volleyball-19-teal-yellow',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh cổ vịt phối vàng',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Họa tiết sọc chéo đứt đoạn chuyển sắc từ xanh cổ vịt ở ngực áo xuống vàng rực ở thân dưới.',
    },
    promptHint:
      'A short-sleeve volleyball jersey featuring a deep teal upper chest and raglan sleeves transitioning via fragmented diagonal geometric streaks into a vibrant yellow lower torso, with a solid yellow back panel. It has a teal V-neck collar with a crisp white triangular front insert and yellow inner trim, curved yellow accents along the outer sleeves, and white breathable side mesh panels. Paired with plain solid black athletic shorts.',
  },
  {
    id: 'volleyball-20-teal-white',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh cổ vịt phối trắng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'teal',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Họa tiết sọc chéo đứt đoạn chuyển sắc từ xanh cổ vịt ở phần trên xuống trắng ở thân dưới, nhấn chi tiết đỏ ở cổ và hông.',
    },
    promptHint:
      'A short-sleeve volleyball jersey with a deep teal upper chest and raglan sleeves that transition through fragmented diagonal geometric streaks into a clean white lower body and solid white back. It features a teal V-neck collar with a bright red triangular front insert, white curved accents on the outer sleeves, and contrasting red and white side panels beneath the arms. Matched with plain solid black volleyball shorts.',
  },
  {
    id: 'volleyball-21-blue-cream',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh bích phối kem',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Họa tiết sọc chéo đứt đoạn chuyển sắc từ xanh dương đậm qua xanh ngọc xuống nền kem nhạt, điểm nhấn đỏ ở cổ và sườn áo.',
    },
    promptHint:
      'A short-sleeve volleyball jersey featuring a royal blue upper chest and raglan sleeves fading through sky-blue fragmented diagonal streaks into a pale cream lower torso. It has a blue and white V-neck collar with a red triangular front insert, cream curved accents along the outer sleeves, and red-and-cream underarm side panels. Paired with plain solid black athletic shorts.',
  },
  {
    id: 'volleyball-22-cream-black',
    shirtType: 'VOLLEYBALL',
    name: 'Kem phối đen',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'beige',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo nền kem bất đối xứng với vai tay phải đen, dải sọc dọc chuyển sắc ngang ngực và họa tiết vân loang cam đen bên hông trái.',
    },
    promptHint:
      'An asymmetric short-sleeve volleyball jersey in warm cream featuring a solid black right shoulder, black right sleeve, and black right side panel. A sweeping black curved band across the upper chest blends into fine vertical pinstripes fading toward the center, complemented by abstract black and soft peach brushstroke textures along the lower left side, and a black-trimmed V-neck collar. Paired with plain solid black volleyball shorts.',
  },
  {
    id: 'volleyball-23-navy-peach',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh đen phối cam kem',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'navy',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh đen chuyển sắc xanh ngọc ở gấu áo, phối vai tay phải cam nhạt cùng dải sọc mảnh ngang ngực và họa tiết loang bên hông.',
    },
    promptHint:
      'An asymmetric short-sleeve volleyball jersey with a deep navy torso fading into bright cyan toward the bottom hem, paired with a solid soft peach right shoulder and right sleeve. A sweeping peach band across the chest tops fine vertical fading pinstripes, while abstract peach-tinted texture accents decorate the lower left side, finished with a peach and turquoise trimmed V-neck collar and a navy back panel. Paired with plain solid black athletic shorts.',
  },
  {
    id: 'volleyball-24-red-navy',
    shirtType: 'VOLLEYBALL',
    name: 'Đỏ phối xanh đen',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'red',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo đỏ bất đối xứng phối vai tay phải xanh đen, dải sọc mảnh ngang ngực và họa tiết vân loang tối màu bên hông trái.',
    },
    promptHint:
      'An asymmetric short-sleeve volleyball jersey in vibrant red featuring a contrasting dark navy right shoulder, right sleeve, and right side panel. Across the upper chest runs a sweeping dark navy arc above fading vertical pinstripes, balanced by dark mottled graphic textures along the lower left side and a navy V-neck collar with thin white inner piping, while the back is red with a single navy sleeve. Paired with plain solid black volleyball shorts.',
  },
  {
    id: 'volleyball-25-white-red',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối đỏ xanh #2',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Thân trắng phối tay phải đỏ, dải sọc dọc chuyển sắc ở ngực và họa tiết vệt sơn đỏ xanh bên hông trái.',
    },
    promptHint:
      'A short-sleeve white volleyball jersey featuring an asymmetric crimson-red right sleeve and side panel, a red-and-teal trimmed V-neck collar, and a plain white left sleeve. Across the upper chest, a red geometric band transitions into thin vertical stripes fading into sky blue, while the lower left flank displays a soft sky-blue gradient accented with dynamic red and navy brush-stroke graphics; the back is solid white except for the red collar trim and red sleeve. The matching athletic shorts are solid black with a clean, minimalist cut and no side stripes.',
  },
  {
    id: 'volleyball-26-sky-navy',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ya phối xanh đậm',
    detail: 'Sát nách · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'minimal',
    colour: 'blue',
    cut: 'men',
    sleeve: 'sleeveless',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'sleeveless',
      pattern_description:
        'Áo sát nách xanh ya trơn nhẹ phối viền vai, cổ chữ V và sườn áo họa tiết hình học xanh đậm.',
    },
    promptHint:
      'A sleeveless sky-blue volleyball jersey with a subtle vertical mesh-like texture and a V-neck collar featuring a small white inset at the base. Dark navy and slate-blue geometric patterned trim runs along the collar edges, shoulder straps, and down the armhole side panels, adding structured contrast to the light-blue torso. The matching shorts are solid black with narrow navy-and-teal patterned side panels along the outer thighs.',
  },
  {
    id: 'volleyball-27-white-blue',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối xanh dương',
    detail: 'Sát nách · Bộ áo trắng & quần đen',
    occasions: ['team', 'company'],
    style: 'minimal',
    colour: 'white',
    cut: 'men',
    sleeve: 'sleeveless',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'sleeveless',
      pattern_description:
        'Thân áo trắng trơn kết hợp mảng vai và sườn áo họa tiết hình học xanh dương đậm.',
    },
    promptHint:
      'A sleeveless white volleyball jersey featuring a squared V-neck collar with dark blue trim and dynamic dark blue abstract-patterned shoulder and side panels extending from the neckline and armholes. The matching black athletic shorts feature dark blue patterned side panels along the outer legs.',
  },
  {
    id: 'volleyball-28-navy-pink',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh navy chuyển sắc hồng',
    detail: 'Form nữ · Tay ngắn · Bộ áo xanh hồng & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'navy',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A short-sleeve volleyball jersey in deep navy blue on the upper chest and raglan sleeves that transitions through royal blue into a halftone dot gradient of pastel pink at the bottom hem. It features a navy V-neck collar with a white center V-trim, light sky-blue and lavender shoulder panels with dark streaked accents, and curved sky-blue side panels. The matching black athletic shorts include light sky-blue angled trim panels at the lower outer sides.',
  },
  {
    id: 'volleyball-29-white-cyan-navy',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng chuyển sắc xanh',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A short-sleeve athletic volleyball jersey featuring a crisp white upper torso that transitions downward through a geometric halftone dot gradient into vibrant cyan and deep navy at the bottom hem. It has a white V-neck collar with navy trim at the base, navy and light blue graphic accents along the shoulders, and curved navy side panels. Paired with solid black athletic shorts accented by a crisp white triangular panel at the lower outer left thigh.',
  },
  {
    id: 'volleyball-30-red-yellow-black',
    shirtType: 'VOLLEYBALL',
    name: 'Đỏ chuyển sắc vàng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'red',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A short-sleeve athletic volleyball jersey in vibrant red that fades downward through a halftone dot gradient into orange and bright yellow at the hem. It features a red and white V-neck collar, black shoulder panels with subtle orange-yellow graphic streaks, and curved black side panels. Paired with black athletic shorts featuring a red triangular accent panel at the lower outer left thigh.',
  },
  {
    id: 'volleyball-31-navy-black-white',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh navy phối đen trắng',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'classic',
    colour: 'navy',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh navy trơn phối cầu vai và tay đen viền trắng, sườn áo phối mảng trắng đen ôm dáng.',
    },
    promptHint:
      'A fitted short-sleeve volleyball jersey with a solid deep navy torso, black raglan-style shoulder and sleeve panels finished with white sleeve cuff accents, and a black-and-white V-neck collar. Tapered white upper side panels blend into black lower side panels along the torso for a contoured athletic silhouette. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-32-white-orange-teal',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối cam đỏ',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'white',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A fitted short-sleeve volleyball jersey featuring a white upper body and sleeves accented by bright red-orange V-neck trim and sleeve cuffs, paired with dark teal shoulder inserts and red upper-shoulder stripes. From mid-torso down, a geometric pattern of small red-orange triangles creates a gradient fade into a solid red-orange hem, framed by curved dark teal and red side panels. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-33-sky-yellow-navy',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh thiên thanh phối vàng',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A fitted short-sleeve volleyball jersey in bright sky blue with vibrant yellow V-neck collar trim, sleeve cuffs, and shoulder stripes accented by dark navy shoulder and underarm side panels. The lower torso transitions through a repeating geometric triangle gradient into a solid bright yellow hem, bordered by thin navy curved piping along the lower sides. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-34-navy-red-white',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh navy phối đỏ trắng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'navy',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A fitted short-sleeve volleyball jersey with a deep navy upper torso and sleeves, highlighted by bright red V-neck trim, sleeve cuffs, and shoulder stripes alongside crisp white shoulder wedges. The lower half fades through a geometric triangle gradient into a solid red hem, framed by curved white and red side panels along the waist. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-35-royal-yellow-white',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh bích phối vàng trắng',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'bold',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'A fitted short-sleeve volleyball jersey in rich royal blue with bright golden-yellow V-neck collar trim, sleeve cuffs, and shoulder stripes complemented by white shoulder inserts. The lower body fades through a repeating geometric triangle gradient into a solid golden-yellow hem, edged by curved white side panels. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-36-navy-white-slate',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh navy phối trắng xám xanh',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'classic',
    colour: 'navy',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh navy phối cầu vai trắng viền mảnh, kết hợp mảng sườn đa sắc trắng và xanh xám ôm dáng.',
    },
    promptHint:
      'A fitted short-sleeve volleyball jersey featuring a solid deep navy torso, a crisp white V-neck collar, and white raglan-style shoulder panels bordered by fine slate-blue piping. The short sleeves combine navy upper bands with white lower panels and cuffs, while sculpted side panels layer white, slate-blue, and navy geometric accents down the waist. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-37-white-black-gold',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối đen vàng',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description: 'Thân áo trắng phối vai đen và dải hông vàng đen uốn lượn nổi bật.',
    },
    promptHint:
      'Short-sleeve white athletic jersey featuring a black V-neck collar with thin gold inner trim, black shoulder and upper-sleeve panels, and contoured mustard-gold and black curved side panels running down to the hem. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-38-red-maroon-black',
    shirtType: 'VOLLEYBALL',
    name: 'Đỏ phối đỏ đô',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'red',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description: 'Áo đỏ tươi phối mảng vai và sọc hông đỏ đô chuyển sắc dạng lưới.',
    },
    promptHint:
      'Short-sleeve bright red jersey with a maroon V-neck collar accented by a small white triangular throat insert, darker maroon mesh-textured raglan shoulder panels fading into the sleeves, and dark maroon vertical side panels with small hem vents. Paired with plain black athletic shorts featuring subtle curved side-hem slits.',
  },
  {
    id: 'volleyball-39-white-blue-red',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối xanh đỏ',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Thân áo trắng họa tiết tam giác chìm phối sọc cong xanh dương, xanh ngọc và đỏ ở vai và hông.',
    },
    promptHint:
      'Short-sleeve white athletic jersey featuring a subtle tonal geometric triangle pattern across the front body, a royal blue V-neck collar, and dynamic curved panels and tapering stripes in red, sky blue, and royal blue running from the shoulders through the underarms and down the lower sides. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-40-purple-black-gold',
    shirtType: 'VOLLEYBALL',
    name: 'Tím phối đen vàng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'purple',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description: 'Áo tím đậm phối cầu vai đen và đường lượn hông vàng đen nổi bật.',
    },
    promptHint:
      'Short-sleeve deep purple athletic jersey featuring a black V-neck collar with thin yellow inner piping, black upper-shoulder panels and sleeve cuffs, and contoured mustard-yellow and black curved side panels extending to the hem. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-41-white-grey',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối xám',
    detail: 'Tay ngắn · Bộ áo & quần xám',
    occasions: ['team'],
    style: 'minimal',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description: 'Áo trắng tối giản phối mảng vai và sọc hông xám nhạt thanh lịch.',
    },
    promptHint:
      'Short-sleeve crisp white athletic jersey with a light grey V-neck collar, light grey mesh-textured raglan shoulder panels, and light grey vertical side panels with small side vents at the hem. Paired with matching light grey athletic shorts featuring tonal textured side panels and curved hem slits.',
  },
  {
    id: 'volleyball-42-sky-teal-black',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc phối xanh đậm',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ngọc sáng phối cầu vai chuyển sắc chấm bi và sọc hông xanh đậm.',
    },
    promptHint:
      'Short-sleeve sky blue athletic jersey featuring a dark teal V-neck collar with a small white triangular throat insert, dark teal raglan shoulder panels transitioning via a halftone dot gradient into the sleeves, and dark teal vertical side panels. Paired with plain black athletic shorts with small side-hem slits.',
  },
  {
    id: 'volleyball-43-navy-red-black',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh đen chuyển đỏ',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'bold',
    colour: 'navy',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Short-sleeve volleyball jersey featuring a smooth gradient from deep navy blue across the chest and sleeves down to vibrant red at the lower torso, accented with a navy V-neck collar, a small white throat insert, red shoulder piping, red triangular sleeve accents, and navy-and-red side panels. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-44-navy-blue-white',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng phối xanh navy',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'navy',
    cut: 'women',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Short-sleeve volleyball jersey featuring a smooth gradient from dark navy across the shoulders and upper chest through vibrant sky blue to crisp white at the lower torso, overlaid with subtle dotted wave textures. It has a V-neck collar with red front trim, white accent stripes on the dark navy raglan shoulders and sleeve panels, and dark navy-to-white curved side panels. Paired with solid black athletic shorts with clean lines.',
  },
  {
    id: 'volleyball-45-teal-pink-black',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc phối hồng đen',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'bold',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ngọc với cổ và viền tay màu hồng, họa tiết đa giác nhọn chuyển sắc hồng ở gấu áo và sườn đen.',
    },
    promptHint:
      'Short-sleeve turquoise-teal jersey with a bright magenta-pink ribbed round collar and matching pink sleeve cuffs fading upward into the sleeves. Features dark green-black contoured side panels accented with curved pink and white piping, plus a sharp geometric zigzag and subtle triangle pattern in pink across the lower front and back hem. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-46-blue-teal',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh bích phối ngọc',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần xanh bích',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'blue',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh bích phối họa tiết hình học tam giác xanh ngọc ở gấu áo, tay áo và hai bên hông trắng viền cam xanh.',
    },
    promptHint:
      'Short-sleeve royal-blue jersey with a white round collar and white sleeve cuffs, featuring jagged white-outlined teal geometric triangle patterns along the sleeve ends and lower hem. White side panels run down the torso accented with slim teal and orange piping and dotted perforations. Paired with matching solid royal-blue athletic shorts.',
  },
  {
    id: 'volleyball-47-pink-blue',
    shirtType: 'VOLLEYBALL',
    name: 'Hồng nhạt phối xanh',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team'],
    style: 'energetic',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo hồng nhạt phối họa tiết tam giác xanh da trời ở gấu áo, tay áo và hai bên hông trắng viền xanh đỏ.',
    },
    promptHint:
      'Short-sleeve pastel-pink jersey with a sky-blue round collar and sky-blue sleeve cuffs, accented by jagged white-outlined sky-blue geometric triangle patterns at the sleeve ends and lower hem. White side panels feature slim sky-blue and coral-red piping with subtle dotted details. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-48-green-cream',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ve chai phối kem',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'company'],
    style: 'classic',
    colour: 'green',
    cut: 'women',
    sleeve: 'short',
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ve chai phối họa tiết tam giác màu kem ở gấu áo, tay áo và hai bên hông kem viền đen đỏ.',
    },
    promptHint:
      'Short-sleeve deep bottle-green jersey with a cream round collar and cream sleeve cuffs, featuring jagged cream-outlined geometric triangle patterns across the sleeve ends and lower hem. Cream side panels run down the torso accented with slim black and red piping and dotted perforations. Paired with solid black athletic shorts.',
  },
  {
    id: 'volleyball-49-sky-lime',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh thiên thanh chuyển xanh cốm',
    detail: 'Tay ngắn · Bộ áo & quần đen',
    occasions: ['team', 'class'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    defaults: { pattern: 'gradient', sleeve: 'short' },
    promptHint:
      'Short-sleeve V-neck volleyball jersey transitioning from sky blue on the chest to lime green at the lower hem via a subtle halftone gradient, with a dark navy V-neck trim, navy-and-lime graphic shoulder panels, and curved navy side inserts. Paired with black athletic shorts featuring sky-blue angled side panels at the lower thighs.',
  },
  {
    id: 'football-51-emerald-white',
    shirtType: 'FOOTBALL',
    name: 'Lục bảo viền trắng',
    detail: 'Cổ tim · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -1000,
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xanh lục bảo, cổ tim và viền tay trắng, sọc chìm hai bên sườn; quần trắng sọc xanh.',
    },
    promptHint:
      'Emerald green jersey with white V-neck collar and cuffs, tone-on-tone diagonal pinstripes at the sides and sleeves only; white shorts with a green side stripe. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-55-crimson-burgundy',
    shirtType: 'FOOTBALL',
    name: 'Đỏ vệt cọ',
    detail: 'Cổ tròn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'bold',
    colour: 'red',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -960,
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description: 'Áo đỏ tươi, cổ tròn đỏ đô, vệt cọ đỏ đô trên vai và tay; quần đỏ đô.',
    },
    promptHint:
      'Bright crimson jersey with a burgundy round collar and dry-brush burgundy strokes over the shoulders and sleeves only; burgundy shorts. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-56-orange-charcoal',
    shirtType: 'FOOTBALL',
    name: 'Cam than chấm',
    detail: 'Cổ tim · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'orange',
    cut: 'men',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -950,
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo cam, cổ tim xám than, chấm bi xám than mờ dần từ gấu; quần xám than sọc cam.',
    },
    promptHint:
      'Vivid orange jersey with a charcoal V-neck collar and charcoal halftone dots fading upward from the hem; charcoal shorts with an orange side stripe. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-57-royal-white',
    shirtType: 'FOOTBALL',
    name: 'Xanh sóng chìm',
    detail: 'Cổ tròn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -940,
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo xanh dương, cổ tròn trắng, sườn trắng, sóng chìm ở phần gấu; quần trắng sườn xanh.',
    },
    promptHint:
      'Royal blue jersey with a white round collar, narrow curved white side panels and faint tonal waves in the bottom third; white shorts with royal-blue side panels. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-58-yellow-green',
    shirtType: 'FOOTBALL',
    name: 'Vàng cổ lá',
    detail: 'Cổ polo · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'yellow',
    cut: 'men',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -930,
    defaults: {
      pattern: 'custom-description',
      collar: 'polo',
      pattern_description:
        'Áo vàng, cổ polo và viền tay xanh lá đậm, họa tiết lá nhỏ ở tay; quần xanh lá đậm.',
    },
    promptHint:
      'Sunny yellow jersey with a dark green polo collar and cuffs, small geometric leaf shapes on the sleeves only; dark green shorts. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-59-purple-pink',
    shirtType: 'FOOTBALL',
    name: 'Tím chuyển hồng',
    detail: 'Cổ tim · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'purple',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -920,
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo tím, tay áo chuyển từ tím sang hồng, viền sườn hồng; quần tím gấu hồng.',
    },
    promptHint:
      'Rich purple jersey with a purple V-neck collar, sleeves blending from purple to hot pink at the cuff, thin pink side piping; purple shorts with a pink hem. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-60-teal-cream',
    shirtType: 'FOOTBALL',
    name: 'Xanh ngọc tay kem',
    detail: 'Cổ tròn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'teal',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -910,
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Thân xanh ngọc đậm, tay raglan và cổ tròn màu kem, hai sọc xanh ở viền tay; quần kem sọc xanh.',
    },
    promptHint:
      'Teal body with cream raglan sleeves and a cream round collar, a fine teal stripe pair near each cuff; cream shorts with a teal side stripe. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-61-silver-red',
    shirtType: 'FOOTBALL',
    name: 'Bạc lưỡi đỏ',
    detail: 'Cổ tim · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'bold',
    colour: 'grey',
    cut: 'men',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -900,
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo xám bạc, cổ tim và viền tay đỏ, vệt xéo đỏ và xám hai bên sườn; quần xám đậm.',
    },
    promptHint:
      'Light silver-grey jersey with a red V-neck collar and cuffs, slanted red and dark-grey blades on the outer sides only; dark grey shorts with a red blade at each side. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-62-pink-navy-check',
    shirtType: 'FOOTBALL',
    name: 'Hồng ca rô navy',
    detail: 'Cổ tròn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'cute',
    colour: 'pink',
    cut: 'men',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -890,
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo hồng nhạt, cổ tròn và viền tay navy, ca rô navy mờ dần ở gấu; quần navy.',
    },
    promptHint:
      'Soft pink jersey with a navy round collar and cuffs, a small navy and pink checkerboard along the hem fading upward; navy shorts. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'volleyball-52-lilac-purple',
    shirtType: 'VOLLEYBALL',
    name: 'Tím cánh hoa',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'cute',
    colour: 'purple',
    cut: 'women',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -860,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo tím nhạt dáng nữ, cổ trụ khoét V tím đậm, cánh hoa tím từ gấu lên một bên; quần tím đậm.',
    },
    promptHint:
      "Women's pale lilac jersey with a deep purple low stand collar and V notch, deep purple brush petals rising from the hem on one side to the waist; deep purple shorts. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-53-black-gold',
    shirtType: 'VOLLEYBALL',
    name: 'Đen kẻ vàng sát nách',
    detail: 'Form nam · Sát nách · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'bold',
    colour: 'black',
    cut: 'men',
    sleeve: 'sleeveless',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -850,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'sleeveless',
      pattern_description:
        'Áo sát nách đen, viền cổ và nách vàng, kẻ xéo vàng mảnh hai bên sườn; quần đen viền vàng.',
    },
    promptHint:
      "Men's sleeveless black jersey with gold V-neck and armhole trim, thin gold diagonal lines on the outer sides only; black shorts with gold side piping. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-54-teal-mint',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh ngọc sương bạc hà',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'teal',
    cut: 'women',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -840,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh ngọc đậm dáng nữ, cổ tim bạc hà, tay và gấu loang bạc hà; quần bạc hà.',
    },
    promptHint:
      "Women's dark teal jersey with a mint V-neck collar and a mint gradient mist on the sleeves and along the hem; mint shorts with teal side panels. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-55-red-white-curve',
    shirtType: 'VOLLEYBALL',
    name: 'Đỏ sườn lượn trắng',
    detail: 'Form nam · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'red',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -830,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo đỏ, cổ tim trắng, đường lượn trắng dọc hai bên sườn; quần trắng đường lượn đỏ.',
    },
    promptHint:
      'Clean red jersey with a white V-neck collar and white swooping curves along the side seams only; white shorts with a red side curve. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-52-navy-gold',
    shirtType: 'FOOTBALL',
    name: 'Đêm ánh kim',
    detail: 'Cổ tròn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'navy',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -990,
    defaults: {
      pattern: 'custom-description',
      collar: 'round',
      pattern_description:
        'Áo xanh navy, cổ tròn và đường chỉ vai màu vàng đồng, họa tiết chữ V chìm ở gấu; quần navy viền vàng đồng.',
    },
    promptHint:
      'Deep navy jersey with a muted gold round collar and gold piping along the shoulder seams, tone-on-tone chevrons in the bottom quarter; navy shorts with gold piping. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-53-white-sky',
    shirtType: 'FOOTBALL',
    name: 'Trắng mảnh trời',
    detail: 'Cổ tim · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'white',
    cut: 'men',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -980,
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo trắng, cổ và viền tay xanh da trời, mảng hình học xanh từ gấu lên; quần xanh da trời.',
    },
    promptHint:
      'White jersey with sky-blue V-neck collar and cuffs, angular sky-blue shards rising from the hem and ending below the chest; sky-blue shorts. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'football-54-black-lime',
    shirtType: 'FOOTBALL',
    name: 'Đen vân chanh',
    detail: 'Cổ tim · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'bold',
    colour: 'black',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -970,
    defaults: {
      pattern: 'custom-description',
      collar: 'v-neck',
      pattern_description:
        'Áo đen, cổ viền xanh chanh, vân đường đồng mức xanh chanh ở tay và sườn; quần đen vân chanh ở gấu.',
    },
    promptHint:
      'Black jersey with lime V-neck trim, thin lime topographic contour lines on the sleeves and outer sides only; black shorts with lime contour lines at the hem. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'volleyball-50-white-coral',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng dải san hô',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'white',
    cut: 'women',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -880,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo trắng dáng nữ, cổ trụ khoét V và dải lượn màu san hô ở tay, eo; quần san hô.',
    },
    promptHint:
      "Women's white jersey with a coral low stand collar and V notch, flowing coral and peach ribbons on the sleeves and at the waist sides; coral shorts. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-51-cobalt-ice',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh pha lê',
    detail: 'Form nam · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'blue',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -870,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh cobalt, cổ tim trắng, mảng tinh thể xanh băng ở vai và tay; quần cobalt.',
    },
    promptHint:
      'Cobalt blue jersey with a white V-neck collar and icy-blue crystal facets on the shoulders and sleeves only; cobalt shorts with an icy-blue facet at each side. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'volleyball-56-white-navy-bars',
    shirtType: 'VOLLEYBALL',
    name: 'Trắng vạch navy sát nách',
    detail: 'Form nam · Sát nách · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'minimal',
    colour: 'white',
    cut: 'men',
    sleeve: 'sleeveless',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -820,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'sleeveless',
      pattern_description:
        'Áo sát nách trắng, viền cổ và nách navy, vạch xéo navy và xanh trời ở gấu; quần navy.',
    },
    promptHint:
      "Men's sleeveless white jersey with navy V-neck and armhole trim, slanted navy and sky-blue bars stacked in the bottom quarter only; navy shorts. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-57-navy-rose',
    shirtType: 'VOLLEYBALL',
    name: 'Navy bụi hồng',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'cute',
    colour: 'navy',
    cut: 'women',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -810,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo navy dáng nữ, cổ trụ khoét V hồng, tay và vai loang đốm hồng; quần navy gấu hồng.',
    },
    promptHint:
      "Women's navy jersey with a rose-pink low stand collar and V notch, a rose-pink speckled gradient on the sleeves and shoulders only; navy shorts with a rose-pink hem. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-58-green-lime',
    shirtType: 'VOLLEYBALL',
    name: 'Xanh nhịp đập',
    detail: 'Form nam · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'green',
    cut: 'men',
    sleeve: 'short',
    ink: 'light',
    // Before the older kits, which only show a front.
    sortOrder: -800,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh lá, cổ tròn xanh đậm, đường nhịp xanh chanh ở tay và gấu; quần xanh đậm.',
    },
    promptHint:
      'Fresh green jersey with a dark green round collar, lime zigzag pulse lines on the sleeves and at the hem only; dark green shorts with lime side piping. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'volleyball-59-apricot-white',
    shirtType: 'VOLLEYBALL',
    name: 'Cam mơ sát nách nữ',
    detail: 'Form nữ · Sát nách · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'energetic',
    colour: 'orange',
    cut: 'women',
    sleeve: 'sleeveless',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -790,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'sleeveless',
      pattern_description:
        'Áo sát nách cam mơ dáng nữ, viền cổ và nách trắng, loang màu đào ở gấu; quần trắng sọc cam.',
    },
    promptHint:
      "Women's sleeveless apricot orange jersey with white V-neck and armhole trim, a pale peach dapple gradient in the bottom third only; white shorts with an orange side stripe. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'volleyball-60-beige-brown',
    shirtType: 'VOLLEYBALL',
    name: 'Be vai đan',
    detail: 'Form nam · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'classic',
    colour: 'beige',
    cut: 'men',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -780,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo be, cổ polo và viền tay nâu đậm, vân đan nâu trên vai; quần nâu đậm.',
    },
    promptHint:
      'Warm beige jersey with a dark brown polo collar and cuffs, a fine dark-brown woven texture on the shoulders only; dark brown shorts. The centre of the chest and the upper back stay plain.',
  },
  {
    id: 'volleyball-61-sky-royal',
    shirtType: 'VOLLEYBALL',
    name: 'Trời loang biển',
    detail: 'Form nữ · Tay ngắn · Bộ áo & quần',
    occasions: ['team', 'class', 'company'],
    style: 'minimal',
    colour: 'blue',
    cut: 'women',
    sleeve: 'short',
    ink: 'dark',
    // Before the older kits, which only show a front.
    sortOrder: -770,
    defaults: {
      pattern: 'custom-description',
      sleeve: 'short',
      pattern_description:
        'Áo xanh da trời dáng nữ, cổ tim xanh dương, loang xanh dương ở phần gấu; quần xanh dương.',
    },
    promptHint:
      "Women's sky blue jersey with a royal blue V-neck collar, blending softly to royal blue in the bottom third, thin white side piping; royal blue shorts. The centre of the chest and the upper back stay plain.",
  },
  {
    id: 'national-01-japan-blue',
    shirtType: 'FOOTBALL',
    name: 'Nhật Bản xanh tia trắng',
    detail: 'Đội tuyển · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'energetic',
    colour: 'blue',
    kitGroup: 'national',
    sortOrder: -2000,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo đội tuyển Nhật Bản xanh dương, tia trắng cong trước ngực, cổ trắng viền đỏ; quần trắng sọc xanh.',
      collar: 'polo',
      has_logo: 'yes',
      logo_position: 'centre-chest',
    },
    promptHint:
      'Royal blue national team jersey with fine white curved rays across the chest, a white collar with red trim and white shoulder stripes; the crest is in the centre of the chest. White shorts with navy side stripes.',
  },
  {
    id: 'national-02-argentina-rays',
    shirtType: 'FOOTBALL',
    name: 'Argentina tia xanh trắng',
    detail: 'Đội tuyển · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    colour: 'white',
    kitGroup: 'national',
    sortOrder: -1990,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo đội tuyển Argentina trắng, tia xanh da trời và navy tỏa từ cổ, tay navy; quần navy.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'centre-chest',
    },
    promptHint:
      'White national team jersey with sky blue and navy rays spreading from the collar and navy sleeves; the crest is in the centre of the chest. Navy shorts with sky blue side stripes.',
  },
  {
    id: 'custom-01-sun-group',
    shirtType: 'FOOTBALL',
    name: 'Vàng đen Sun Group',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['company', 'team', 'event'],
    style: 'bold',
    colour: 'yellow',
    kitGroup: 'custom',
    sortOrder: -1980,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo vàng họa tiết hình thoi chìm, vai và sườn đen, viền cong trắng, cổ đen.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      'Yellow jersey with a tone-on-tone diamond pattern, black collar, shoulder and side panels and white curved piping. The front shows a diamond logo on the wearer\'s left chest and the sample words "SUN GROUP" in outlined block letters across the chest.',
  },
  {
    id: 'custom-02-novaland',
    shirtType: 'FOOTBALL',
    name: 'Xanh lá navy Novaland',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['company', 'team', 'event'],
    style: 'energetic',
    colour: 'green',
    kitGroup: 'custom',
    sortOrder: -1970,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo xanh lá nhạt họa tiết xoáy, tay và sườn navy, cổ và viền tay xanh lá.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Light green jersey with a fine swirl pattern, navy sleeves and side panels, and a bright green collar and cuffs. The front shows a green cube logo on the wearer's left chest and a navy sample number in the centre of the chest, with no words.",
  },
  {
    id: 'national-03-spain-red',
    shirtType: 'FOOTBALL',
    name: 'Tây Ban Nha đỏ tay navy',
    detail: 'Đội tuyển · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    colour: 'red',
    kitGroup: 'national',
    sortOrder: -1955,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo đội tuyển Tây Ban Nha đỏ, sọc vàng mảnh, tay navy, vai sọc vàng; quần navy.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Red national team jersey with thin vertical yellow pinstripes, navy sleeves with yellow shoulder stripes and a navy collar with a yellow V; the crest is on the wearer's left chest. Navy shorts with red and yellow side stripes.",
  },
  {
    id: 'national-04-japan-white',
    shirtType: 'FOOTBALL',
    name: 'Nhật Bản trắng sọc màu',
    detail: 'Đội tuyển · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'minimal',
    colour: 'white',
    kitGroup: 'national',
    sortOrder: -1950,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo đội tuyển Nhật Bản trắng kem, sọc dọc mảnh nhiều màu, cổ và viền tay đen; quần đen.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Off-white national team jersey with thin vertical multicolour pinstripes, black collar, cuffs and shoulder stripes; the black crest is on the wearer's left chest. Black shorts with white side stripes.",
  },
  {
    id: 'national-05-argentina-black',
    shirtType: 'FOOTBALL',
    name: 'Argentina đen hoa văn xanh',
    detail: 'Đội tuyển · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    colour: 'black',
    kitGroup: 'national',
    sortOrder: -1945,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo đội tuyển Argentina đen, hoa văn dây lá xanh dương, cổ và viền tay trắng; quần đen.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Black national team jersey with large blue and sky blue scrolling leaf ornaments, white trim on the collar and cuffs; the crest is on the wearer's left chest. Black shorts with white side stripes.",
  },
  {
    id: 'club-01-real-madrid-white',
    shirtType: 'FOOTBALL',
    name: 'Real Madrid trắng viền xanh lá',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'classic',
    colour: 'white',
    kitGroup: 'national',
    sortOrder: -1940,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo CLB Real Madrid trắng, cổ và viền tay xanh lá đậm, vai sọc hồng; quần xanh lá đậm.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "White club jersey with a dark green collar and cuffs and pink shoulder stripes; the club crest is on the wearer's left chest and the sponsor words are across the chest. Three pink stripes run down the lower back. Dark green shorts.",
  },
  {
    id: 'club-02-barcelona-stripes',
    shirtType: 'FOOTBALL',
    name: 'Barcelona sọc xanh đỏ',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'classic',
    colour: 'blue',
    kitGroup: 'national',
    sortOrder: -1935,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo CLB Barcelona sọc dọc xanh dương và đỏ đô, chi tiết vàng; quần đen.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Club jersey with wide vertical royal blue and dark red stripes and yellow details; the club crest is on the wearer's left chest and a round yellow sponsor mark is in the centre of the chest. Black shorts with a red side stripe.",
  },
  {
    id: 'club-03-man-united-red',
    shirtType: 'FOOTBALL',
    name: 'Manchester United đỏ',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'classic',
    colour: 'red',
    kitGroup: 'national',
    sortOrder: -1930,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo CLB Manchester United đỏ, vai sọc đen, cổ và viền tay đen trắng; quần trắng.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Red club jersey with black shoulder stripes and a black and white collar and cuffs; the club crest is on the wearer's left chest and the white sponsor word is across the chest. White shorts with black side stripes.",
  },
  {
    id: 'club-04-man-city-sky',
    shirtType: 'FOOTBALL',
    name: 'Manchester City xanh da trời',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'energetic',
    colour: 'blue',
    kitGroup: 'national',
    sortOrder: -1925,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo CLB Manchester City xanh da trời, nhạt dần xuống gấu, cổ và viền tay trắng; quần trắng.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Sky blue club jersey fading to white towards the hem, with a white collar, cuffs and side shapes; the club crest is on the wearer's left chest and the white sponsor words are across the chest. White shorts.",
  },
  {
    id: 'club-05-inter-miami-pink',
    shirtType: 'FOOTBALL',
    name: 'Inter Miami hồng',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'cute',
    colour: 'pink',
    kitGroup: 'national',
    sortOrder: -1920,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo CLB Inter Miami hồng, sọc dọc đậm nhạt, vai sọc đen; quần hồng.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Pink club jersey with tone-on-tone vertical stripes and black shoulder stripes; the round black club crest is on the wearer's left chest and a black sponsor mark is in the centre of the chest. Pink shorts with black side stripes.",
  },
  {
    id: 'club-06-ac-milan-stripes',
    shirtType: 'FOOTBALL',
    name: 'AC Milan sọc đỏ đen',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    colour: 'red',
    kitGroup: 'national',
    sortOrder: -1915,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo CLB AC Milan sọc dọc đỏ và đen, chữ trắng; quần trắng.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Club jersey with wide vertical red and black stripes and black sleeves; the club crest is on the wearer's left chest and the white sponsor words are across the chest. White shorts.",
  },
  {
    id: 'club-07-al-nassr-yellow',
    shirtType: 'FOOTBALL',
    name: 'Al Nassr vàng',
    detail: 'Câu lạc bộ · Thay tên và số',
    occasions: ['team', 'friends', 'event'],
    style: 'bold',
    colour: 'yellow',
    kitGroup: 'national',
    sortOrder: -1910,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo CLB Al Nassr vàng, vai sọc navy, cổ và viền tay navy; quần xanh navy.',
      collar: 'round',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Yellow club jersey with navy shoulder stripes, collar and cuffs; the round club crest is on the wearer's left chest and the navy sponsor word is across the chest. Navy blue shorts with yellow side stripes.",
  },
  {
    id: 'custom-03-pink-check',
    shirtType: 'FOOTBALL',
    name: 'Hồng phấn caro navy',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'cute',
    colour: 'pink',
    kitGroup: 'custom',
    sortOrder: -1905,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo hồng phấn họa tiết caro chìm, cổ, viền tay và sườn navy, vai họa tiết tam giác.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Blush pink jersey with a tone-on-tone diamond check, navy collar, cuffs and curved side panels, and navy and white triangles on the shoulders. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-04-lavender-maze',
    shirtType: 'FOOTBALL',
    name: 'Tím lavender navy',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'minimal',
    colour: 'purple',
    kitGroup: 'custom',
    sortOrder: -1900,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo tím lavender họa tiết đường kẻ hình học, cổ, viền tay và sườn navy.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Lavender jersey with a tone-on-tone geometric line pattern, navy collar, cuffs and curved side panels, and navy and white triangles on the shoulders. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-05-navy-zigzag',
    shirtType: 'FOOTBALL',
    name: 'Navy zigzag viền vàng',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'energetic',
    colour: 'navy',
    kitGroup: 'custom',
    sortOrder: -1895,
    defaults: {
      pattern: 'custom-description',
      pattern_description:
        'Áo xanh navy họa tiết zigzag xanh dương, viền và chữ vàng, vai họa tiết tam giác vàng.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Navy jersey with a royal blue zigzag pattern, yellow piping, lettering and triangles on the shoulders. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-06-red-triangle',
    shirtType: 'FOOTBALL',
    name: 'Đỏ tam giác đen vàng',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'bold',
    colour: 'red',
    kitGroup: 'custom',
    sortOrder: -1890,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo đỏ họa tiết tam giác chìm, cổ và sườn đen, viền và chữ vàng.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Red jersey with tone-on-tone triangles, black collar, cuffs and side panels, and yellow piping and lettering. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-07-blue-grunge',
    shirtType: 'FOOTBALL',
    name: 'Xanh trắng loang đỏ',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'energetic',
    colour: 'blue',
    kitGroup: 'custom',
    sortOrder: -1885,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo xanh dương loang trắng kiểu cọ sơn, sườn và chữ đỏ, viền xanh nhạt.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Royal blue and white jersey with a rough brushed diagonal pattern, red side panels and lettering, and light blue trim. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-08-green-arrow',
    shirtType: 'FOOTBALL',
    name: 'Xanh rêu mũi tên',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'bold',
    colour: 'green',
    kitGroup: 'custom',
    sortOrder: -1880,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo xanh rêu đậm họa tiết mũi tên dọc, sườn trắng viền vàng, chữ trắng.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Dark green jersey with vertical shaded arrow shapes, white side panels with yellow piping and white lettering. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-09-yellow-maze',
    shirtType: 'FOOTBALL',
    name: 'Vàng mê cung navy',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'minimal',
    colour: 'yellow',
    kitGroup: 'custom',
    sortOrder: -1875,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo vàng nhạt họa tiết mê cung chìm, cổ, viền tay và sườn navy.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Pale yellow jersey with a fine tone-on-tone maze pattern, navy collar, cuffs, side panels and lettering. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-10-pink-marble',
    shirtType: 'FOOTBALL',
    name: 'Hồng vân đá đen',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['team', 'company', 'class', 'event'],
    style: 'energetic',
    colour: 'pink',
    kitGroup: 'custom',
    sortOrder: -1870,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo hồng đậm họa tiết vân đá, cổ, viền tay, sườn và chữ đen.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "Hot pink jersey with a tone-on-tone marble swirl, black collar, cuffs, side panels and lettering. The front shows a sample shield crest on the wearer's left chest and a sample number 10 on the other side of the chest, with no words.",
  },
  {
    id: 'custom-11-orange-hung-thinh',
    shirtType: 'FOOTBALL',
    name: 'Cam xanh lá Hưng Thịnh',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['company', 'team', 'event'],
    style: 'bold',
    colour: 'orange',
    kitGroup: 'custom',
    sortOrder: -1865,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo cam tay xanh lá, sườn xanh lá uốn cong, họa tiết hoa chìm.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      'Orange jersey with green sleeves and curved green side panels and a faint flower pattern. The front shows a white round flower logo on the wearer\'s left chest and the sample words "HUNGTHINHLAND" in white capitals across the chest, with no number.',
  },
  {
    id: 'custom-12-white-nam-long',
    shirtType: 'FOOTBALL',
    name: 'Trắng đỏ Nam Long',
    detail: 'Tự thiết kế · Đổi logo, tên đội, tên và số',
    occasions: ['company', 'team', 'event'],
    style: 'classic',
    colour: 'white',
    kitGroup: 'custom',
    sortOrder: -1860,
    defaults: {
      pattern: 'custom-description',
      pattern_description: 'Áo trắng họa tiết chìm, tay đỏ, sườn hoa văn đỏ trắng.',
      collar: 'v-neck',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    promptHint:
      "White jersey with a faint grey pattern, red sleeves and red and white ornamental side panels. The front shows a red square logo on the wearer's left chest and a small red sample number in the centre of the chest, with no words.",
  },
];

/**
 * Since 2026-12-21 the football gallery holds only kits with a group, and volleyball is not offered.
 * The older kits stay in the table, hidden, because orders and drafts made from them need them.
 */
export const TEMPLATES: TemplateSeed[] = ALL.map((template) =>
  template.shirtType !== 'PRINTED' && !template.kitGroup
    ? { ...template, active: false }
    : template,
);
