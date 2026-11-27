import { IsInt, IsString, Max, Min } from 'class-validator';
import { ChosenSpecs } from './catalog.port.js';

/** The body for a quote and for a new design session. */
export class ChosenSpecsDto implements ChosenSpecs {
  @IsString()
  productId!: string;

  @IsString()
  colourId!: string;

  @IsString()
  materialId!: string;

  @IsString()
  size!: string;

  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity!: number;
}
