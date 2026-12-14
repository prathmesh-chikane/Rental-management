// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.

// LoginDto: Login करताना येणारा email आणि password (किमान 6 अक्षरे) तपासण्यासाठी वापरला जातो.
import {
    IsEmail,
    IsNotEmpty,
    IsString,
    MinLength,
} from 'class-validator';

export class LoginDto {
    // Email validation
    @IsEmail()
    @IsNotEmpty()
    email: string;

    // Password validation
    @IsString()
    @IsNotEmpty()
    @MinLength(6)
    password: string;
}
