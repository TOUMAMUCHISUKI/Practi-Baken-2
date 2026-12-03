import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class RestablecerPasswordDto {
  @ApiProperty({
    description: 'Correo electrónico asociado a la cuenta',
    example: 'ana@example.com',
    format: 'email',
  })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({
    description: 'Código OTP de seis dígitos recibido por correo electrónico',
    example: '123456',
  })
  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'El código OTP debe contener exactamente seis dígitos',
  })
  codigoOtp!: string;

  @ApiProperty({
    description: 'Nueva contraseña de al menos 6 caracteres',
    example: 'secreto123',
    format: 'password',
    writeOnly: true,
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  nuevaPassword!: string;
}
