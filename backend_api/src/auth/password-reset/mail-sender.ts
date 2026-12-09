import { Logger } from '@nestjs/common';

// Token DI: AuthModule chọn bản log hoặc Brevo theo MAIL_MODE; test thay bằng bản giả ghi lại mã.
export abstract class MailSender {
  // Lỗi gửi → ném Error (không chứa email hay mã).
  abstract sendResetCode(to: string, code: string): Promise<void>;
}

// MAIL_MODE=log (chỉ ngoài production, xem resolveMailConfig): in mã ra log để thử luồng khi phát triển.
export class LogMailSender extends MailSender {
  private readonly logger = new Logger('MailSender');

  async sendResetCode(to: string, code: string): Promise<void> {
    this.logger.warn(`[DEV] Mã đặt lại mật khẩu cho ${to}: ${code}`);
  }
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

// Gửi qua HTTP API (không qua SMTP: nền tảng miễn phí thường chặn cổng SMTP ra ngoài).
export class BrevoMailSender extends MailSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    super();
  }

  async sendResetCode(to: string, code: string): Promise<void> {
    const res = await this.fetchFn(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': this.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'SmartFit AI', email: this.from },
        to: [{ email: to }],
        subject: 'SmartFit AI — Mã đặt lại mật khẩu',
        htmlContent:
          '<p>Mã đặt lại mật khẩu SmartFit AI của bạn:</p>' +
          `<p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p>` +
          '<p>Mã có hiệu lực trong 10 phút.</p>' +
          '<p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>',
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Brevo trả HTTP ${res.status}`);
  }
}
