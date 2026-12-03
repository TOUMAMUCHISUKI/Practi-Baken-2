import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { compile, type TemplateDelegate } from 'handlebars';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Transporter } from 'nodemailer';

export const MAIL_TRANSPORTER = 'MAIL_TRANSPORTER';

type OtpTemplateContext = {
	otpCode: string;
	imageUrl?: string;
};

@Injectable()
export class MailService {
	private readonly logger = new Logger(MailService.name);
	private readonly otpTemplate: TemplateDelegate<OtpTemplateContext>;
	private readonly otpImageUrl: string | undefined;

	constructor(
		@Inject(MAIL_TRANSPORTER) private readonly transporter: Transporter,
		private readonly configService: ConfigService,
	) {
		const templatePath = join(__dirname, 'templates', 'otp.hbs');
		this.otpTemplate = compile<OtpTemplateContext>(
			readFileSync(templatePath, 'utf8'),
		);

		const configuredImageUrl = this.configService
			.get<string>('MAIL_IMAGE_URL')
			?.trim();
		if (configuredImageUrl) {
			let parsedImageUrl: URL;
			try {
				parsedImageUrl = new URL(configuredImageUrl);
			} catch {
				throw new Error(
					'MAIL_IMAGE_URL debe ser una URL absoluta HTTP o HTTPS.',
				);
			}

			if (!['http:', 'https:'].includes(parsedImageUrl.protocol)) {
				throw new Error('MAIL_IMAGE_URL debe usar el protocolo HTTP o HTTPS.');
			}
		}
		this.otpImageUrl = configuredImageUrl || undefined;
	}

	async sentOtpEmail(email: string, otpCode: string): Promise<void> {
		const html = this.otpTemplate({
			otpCode,
			imageUrl: this.otpImageUrl,
		});

		let attempt = 0;
		while (true) {
			try {
				const result = await this.transporter.sendMail({
					from: this.configService.getOrThrow<string>('MAIL_FROM'),
					to: email,
					subject: 'Código de inicio de sesión',
					text: `Tu código temporal para iniciar sesión es: ${otpCode}`,
					html,
				});

				this.logger.log(`Correo OTP enviado. Message ID: ${result.messageId}`);
				return;
			} catch (error) {
				if (attempt < 2 && this.isConnectionError(error)) {
					attempt += 1;
					this.logger.warn(
						`Falló la conexión SMTP; reintento ${attempt} de 2.`,
					);
					await new Promise((resolve) =>
						setTimeout(resolve, attempt * 500),
					);
					continue;
				}

				this.logger.error(
					'No fue posible enviar el correo OTP.',
					error instanceof Error ? error.stack : undefined,
				);
				throw error;
			}
		}
	}

	private isConnectionError(
		error: unknown,
	): error is Error & {
		code?: string;
		command?: string;
		originalCode?: string;
	} {
		if (!(error instanceof Error)) {
			return false;
		}

		const smtpError = error as Error & {
			code?: string;
			command?: string;
			originalCode?: string;
		};
		const transientCodes = [
			'ECONNRESET',
			'ETIMEDOUT',
			'ESOCKET',
			'ECONNECTION',
			'EDNS',
		];

		return (
			smtpError.command === 'CONN' &&
			[smtpError.code, smtpError.originalCode].some(
				(code) => code !== undefined && transientCodes.includes(code),
			)
		);
	}
}
