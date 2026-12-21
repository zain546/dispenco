import { IsString, IsNotEmpty, IsNumber, Min, Max, IsBoolean, IsOptional } from 'class-validator';

export class CreateTaxRateDto {
  @IsString()
  @IsOptional()
  storeId?: string;

  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent!: number;

  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}
