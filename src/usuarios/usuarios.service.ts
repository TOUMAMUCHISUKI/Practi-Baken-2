import {
    ConflictException,
    Injectable,
} from '@nestjs/common';
import { CreateUsuarioDto } from './dto/create-usuario.dto';
import { UsuarioEntity } from './entities/usuario.entity';
import {
    LessThan,
    MoreThan,
    Repository,
} from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { RolService } from 'src/rol/rol.service';

@Injectable()
export class UsuariosService {
    constructor(
        @InjectRepository(UsuarioEntity)
        private readonly usuariosRepository: Repository<UsuarioEntity>,
        private readonly rolService: RolService
    ) {}

    async findByEmail(email: string, includePassword = false): Promise<UsuarioEntity | null>{
        const normalizedEmail = email.trim().toLowerCase();
        const query = this.usuariosRepository.createQueryBuilder('usuario')
            .leftJoinAndSelect('usuario.rol', 'rol')
            .where('LOWER(TRIM(usuario.email)) = :email', {
                email: normalizedEmail,
            });

        if (includePassword) {
            query.addSelect('usuario.password');
        }

        return query.getOne();
    }

    async findOne(id: number): Promise<UsuarioEntity | null> {
        return this.usuariosRepository.findOne({
            where: { id },
        });
    }

    async create(createUsuarioDto: CreateUsuarioDto) {
        const email = createUsuarioDto.email.trim().toLowerCase();
        const userExists = await this.usuariosRepository
            .createQueryBuilder('usuario')
            .where('LOWER(TRIM(usuario.email)) = :email', { email })
            .getOne();
        if (userExists) {
            throw new ConflictException(`El email ${email} ya está registrado`);
        }

        //Asignar rol al usuario
        const rolId = createUsuarioDto.rolId;
        const rol = await this.rolService.findOne(rolId);
        if (!rol) {
            throw new ConflictException(`El rol con ID ${rolId} no existe`);
        }

        //Crear el usuario con el rol asignado
        const newUser = this.usuariosRepository.create({
            ...createUsuarioDto,
            email,
            rol: rol
        });

        const userSaved = await this.usuariosRepository.save(newUser);

        //Omitir la contraseña en la respuesta
        const { password, ...userWithoutPassword } = userSaved;

        return {
            mesage: 'Usuario creado exitosamente',
            user: userWithoutPassword
        }

        
    }

    async saveOtpCode(
        userId: number,
        hashedOtpCode: string,
        otpExpiresAt: Date,
    ): Promise<void> {
        await this.usuariosRepository.update(userId, { 
            otpCode: hashedOtpCode,
            otpExpiresAt,
            otpAttempts: 0,
        });
    }

    async incrementOtpAttempts(
        userId: number,
        hashedOtpCode: string,
        now: Date,
        maxAttempts: number,
    ): Promise<boolean> {
        const result = await this.usuariosRepository
            .createQueryBuilder()
            .update(UsuarioEntity)
            .set({ otpAttempts: () => '`otpAttempts` + 1' })
            .where('id = :userId', { userId })
            .andWhere('otpCode = :hashedOtpCode', { hashedOtpCode })
            .andWhere('otpExpiresAt > :now', { now })
            .andWhere('otpAttempts < :maxAttempts', { maxAttempts })
            .execute();

        return (result.affected ?? 0) > 0;
    }

    async consumeOtpCode(
        userId: number,
        hashedOtpCode: string,
        now: Date,
        maxAttempts: number,
    ): Promise<boolean> {
        const result = await this.usuariosRepository.update(
            {
                id: userId,
                otpCode: hashedOtpCode,
                otpExpiresAt: MoreThan(now),
                otpAttempts: LessThan(maxAttempts),
            },
            {
                otpCode: null,
                otpExpiresAt: null,
                otpAttempts: 0,
            },
        );

        return (result.affected ?? 0) > 0;
    }

    async updatePasswordWithOtp(
        userId: number,
        hashedOtpCode: string,
        hashedPassword: string,
        now: Date,
        maxAttempts: number,
    ): Promise<boolean> {
        const result = await this.usuariosRepository.update(
            {
                id: userId,
                otpCode: hashedOtpCode,
                otpExpiresAt: MoreThan(now),
                otpAttempts: LessThan(maxAttempts),
            },
            {
                password: hashedPassword,
                otpCode: null,
                otpExpiresAt: null,
                otpAttempts: 0,
            },
        );

        return (result.affected ?? 0) > 0;
    }
}