import {
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { DiscountType, PaymentMethod } from '@prisma/client';

export class CartItemDto {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsNumber()
  @Min(0.01)
  @IsOptional()
  unitPrice?: number;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(['BOX', 'UNIT', 'PACK'])
  unitType?: 'BOX' | 'UNIT' | 'PACK';

  @IsNumber()
  @Min(0)
  @IsOptional()
  discount?: number;

  @IsEnum(DiscountType)
  @IsOptional()
  discountType?: DiscountType;

  @IsNumber()
  @Min(0)
  @IsOptional()
  taxRatePercent?: number;

  @IsString()
  @IsOptional()
  productName?: string;

  @IsString()
  @IsOptional()
  unit?: string;
}

export class CreateSaleDto {
  @IsString()
  @IsOptional()
  clientTxId?: string;
  @IsString()
  @IsOptional()
  storeId?: string;

  @IsString()
  @IsOptional()
  customerId?: string;

  @IsString()
  @IsOptional()
  customerName?: string;

  @IsString()
  @IsOptional()
  customerPhone?: string;

  @IsString()
  @IsOptional()
  doctorName?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CartItemDto)
  items!: CartItemDto[];

  @IsNumber()
  @Min(0)
  @IsOptional()
  overallDiscount?: number;

  @IsEnum(DiscountType)
  @IsOptional()
  overallDiscountType?: DiscountType;

  @IsEnum(PaymentMethod)
  @IsOptional()
  paymentMethod?: PaymentMethod;

  @IsString()
  @IsOptional()
  notes?: string;
}
