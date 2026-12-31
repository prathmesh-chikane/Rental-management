// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.
import {
  IsArray,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdatePropertyDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  mapEmbedUrl?: string;

  @IsString()
  @IsOptional()
  mapDirectionUrl?: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  units?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  occupied?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  rent?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  monthlyRevenue?: number;

  @IsString()
  @IsOptional()
  status?: string;

  @IsNumber()
  @IsOptional()
  rating?: number;

  @IsString()
  @IsOptional()
  image?: string;

  // नवीन: floor plan photo (आधी नव्हता, म्हणून edit करताना काढून टाकला जायचा)
  @IsString()
  @IsOptional()
  floorPlanImage?: string;

  // नवीन: room photos (आधी नव्हते, म्हणून edit करताना काढून टाकले जायचे)
  @IsObject()
  @IsOptional()
  roomImages?: {
    living?: string;
    kitchen?: string;
    bath?: string;
    bedroom?: string;
    balcony?: string;
  };

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @IsInt()
  @Min(1900)
  @Max(2200)
  @IsOptional()
  constructionYear?: number;

  @IsInt()
  @Min(0)
  @Max(200)
  @IsOptional()
  yearOfAge?: number;

  @IsString()
  @IsOptional()
  landmark?: string;

  @IsNumber()
  @Min(1)
  @IsOptional()
  carpetArea?: number;

  @IsInt()
  @Min(1)
  @Max(150)
  @IsOptional()
  totalFloors?: number;

  @IsString()
  @IsOptional()
  managerName?: string;

  @Matches(/^[6-9][0-9]{9}$/)
  @IsOptional()
  managerPhone?: string;

  @IsString()
  @MaxLength(500)
  @IsOptional()
  description?: string;
}
