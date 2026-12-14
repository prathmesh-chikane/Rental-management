// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class CompanySettingsDto {
  @IsString()
  companyName: string;

  @IsEmail()
  contactEmail: string;

  @IsString()
  contactPhone: string;

  @IsString()
  address: string;

  @IsString()
  gstin: string;

  @IsString()
  pan: string;
}

class BankingSettingsDto {
  @IsString()
  bankName: string;

  @IsString()
  accountHolder: string;

  @IsString()
  accountNumber: string;

  @IsString()
  ifscCode: string;

  @IsString()
  upiId: string;
}

class RentSettingsDto {
  @IsInt()
  @Min(1)
  @Max(28)
  dueDay: number;

  @IsInt()
  @Min(0)
  @Max(30)
  graceDays: number;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(100)
  lateFeePercent: number;
}

class NotificationSettingsDto {
  @IsBoolean()
  rentReminder: boolean;

  @IsInt()
  @Min(1)
  @Max(15)
  reminderDays: number;

  @IsBoolean()
  leaseExpiry: boolean;

  @IsInt()
  @Min(7)
  @Max(180)
  expiryDays: number;

  @IsBoolean()
  maintenanceUpdates: boolean;
}

export class PatchSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => CompanySettingsDto)
  company?: CompanySettingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => BankingSettingsDto)
  banking?: BankingSettingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => RentSettingsDto)
  rent?: RentSettingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationSettingsDto)
  notifications?: NotificationSettingsDto;
}
