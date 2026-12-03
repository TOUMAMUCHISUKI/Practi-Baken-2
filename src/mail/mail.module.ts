import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { MAIL_TRANSPORTER, MailService } from './mail.service';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MAIL_TRANSPORTER,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const port = Number(configService.getOrThrow<string>('MAIL_PORT'));

        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          throw new Error('MAIL_PORT debe ser un puerto válido entre 1 y 65535.');
        }

        const secureSetting = (configService.get<string>('MAIL_SECURE') ?? '')
          .trim()
          .toLowerCase();
        if (secureSetting && !['true', 'false'].includes(secureSetting)) {
          throw new Error('MAIL_SECURE debe ser true o false.');
        }

        const secure =
          secureSetting === ''
            ? port === 465
            : secureSetting === 'true';

        return nodemailer.createTransport({
          host: configService.getOrThrow<string>('MAIL_HOST'),
          port,
          secure,
          connectionTimeout: 15_000,
          greetingTimeout: 15_000,
          socketTimeout: 30_000,
          auth: {
            user: configService.getOrThrow<string>('MAIL_USER'),
            pass: configService.getOrThrow<string>('MAIL_PASSWORD'),
          },
        });
      },
    },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
