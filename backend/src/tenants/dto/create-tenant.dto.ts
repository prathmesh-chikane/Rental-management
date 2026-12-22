// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.
import { IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateTenantDto {
  @IsString()
  @IsOptional()
  ownerId?: string;

  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  phone: string;

  @IsString()
  @IsOptional()
  emergencyContact?: string;

  @IsString()
  @IsOptional()
  propertyName?: string;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsString()
  @IsOptional()
  wing?: string;

  @IsNumber()
  @IsOptional()
  monthlyRent?: number;

  @IsNumber()
  @IsOptional()
  securityDeposit?: number;

  @IsString()
  @IsOptional()
  moveInDate?: string;

  @IsString()
  @IsOptional()
  leaseEndDate?: string;

  @IsString()
  @IsOptional()
  aadhaarNumber?: string;

  @IsString()
  @IsOptional()
  policeVerification?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}
