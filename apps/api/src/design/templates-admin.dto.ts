import { applyDecorators } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  KIT_COLOURS,
  PRINTED_COLOURS,
  KIT_CUTS,
  KIT_GROUPS,
  KIT_SLEEVES,
  type KitColour,
  type PrintedColour,
  type KitCut,
  type KitGroup,
  type KitInk,
  type KitSleeve,
} from '@shirt-design/shared';

export const OCCASIONS = ['class', 'team', 'company', 'event', 'friends', 'family'] as const;
export const STYLES = ['minimal', 'energetic', 'bold', 'cute', 'classic'] as const;
const SHIRT_TYPES = ['PRINTED', 'FOOTBALL', 'VOLLEYBALL'] as const;

/** A form sends text fields: a list or an object arrives as JSON, a list also as "a,b". */
const parseJson = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};
const parseList = ({ value }: { value: unknown }) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return value;
  const parsed = parseJson({ value });
  return Array.isArray(parsed)
    ? parsed
    : value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
};
const parseBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

// Each field's checks, shared by the new-template form and the edit.
const Name = () => applyDecorators(IsString(), Length(2, 80));
/** The card's second line; empty is allowed. */
const Detail = () => applyDecorators(IsOptional(), IsString(), Length(0, 80));
const Occasions = () =>
  applyDecorators(
    Transform(parseList),
    IsArray(),
    ArrayMinSize(1),
    ArrayMaxSize(OCCASIONS.length),
    IsIn(OCCASIONS, { each: true }),
  );
const Style = () => IsIn(STYLES);
/** "Mô tả cho AI": English works best with the image model. */
const PromptHint = () => applyDecorators(IsString(), Length(10, 1000));
/** Answers the template fills in; checked against the shirt type's questions. */
const Defaults = () => applyDecorators(IsOptional(), Transform(parseJson), IsObject());
/** A kit's main colour or a print's shirt; the service checks which list fits the shirt type. */
const Colour = () =>
  applyDecorators(
    IsOptional(),
    IsIn([...new Set<string>([...KIT_COLOURS, ...PRINTED_COLOURS.map((colour) => colour.id)])]),
  );
/** Team kits: the gallery filters, and the live preview's text colour or "none". */
const KitCutTag = () => applyDecorators(IsOptional(), IsIn(KIT_CUTS));
const KitSleeveTag = () => applyDecorators(IsOptional(), IsIn(KIT_SLEEVES));
/** Football only: whose kit it is, or "none" for a plain kit without a sample name and number. */
const KitGroupTag = () => applyDecorators(IsOptional(), IsIn([...KIT_GROUPS, 'none']));
const PreviewInk = () => applyDecorators(IsOptional(), IsIn(['light', 'dark', 'none']));
const SortOrder = () =>
  applyDecorators(
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(-100000),
    Max(100000),
  );
const Active = () => applyDecorators(IsOptional(), Transform(parseBoolean), IsBoolean());

/** A new template. Its shirt type is fixed for good, since each draft is made for one shirt type. */
export class NewTemplateDto {
  @IsIn(SHIRT_TYPES)
  shirtType!: (typeof SHIRT_TYPES)[number];

  @Name() name!: string;
  @Detail() detail?: string;
  @Occasions() occasions!: string[];
  @Style() style!: string;
  @PromptHint() promptHint!: string;
  @Defaults() defaults?: Record<string, unknown>;
  @SortOrder() sortOrder?: number;
  @Active() active?: boolean;
  @Colour() colour?: KitColour | PrintedColour;
  @KitCutTag() cut?: KitCut;
  @KitSleeveTag() sleeve?: KitSleeve;
  @KitGroupTag() kitGroup?: KitGroup | 'none';
  @PreviewInk() previewInk?: KitInk | 'none';
}

/** An edit: any of the fields, or `active` alone to hide or show the template. */
export class TemplateChangesDto {
  @IsOptional() @Name() name?: string;
  @Detail() detail?: string;
  @IsOptional() @Occasions() occasions?: string[];
  @IsOptional() @Style() style?: string;
  @IsOptional() @PromptHint() promptHint?: string;
  @Defaults() defaults?: Record<string, unknown>;
  @SortOrder() sortOrder?: number;
  @Active() active?: boolean;
  @Colour() colour?: KitColour | PrintedColour;
  @KitCutTag() cut?: KitCut;
  @KitSleeveTag() sleeve?: KitSleeve;
  @KitGroupTag() kitGroup?: KitGroup | 'none';
  @PreviewInk() previewInk?: KitInk | 'none';
}

export class TemplateListDto {
  @IsOptional()
  @IsIn(SHIRT_TYPES)
  shirtType?: (typeof SHIRT_TYPES)[number];
}
