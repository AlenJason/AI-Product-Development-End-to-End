// Cách gửi email mã đặt lại mật khẩu. log = in mã ra log (chỉ khi phát triển); brevo = Brevo Transactional Email API;
// disabled = production chưa cấu hình mail → chức năng quên mật khẩu trả 503.
export interface MailConfig {
  mode: 'log' | 'brevo' | 'disabled';
  brevoApiKey?: string;
  from?: string;
}

export const MAIL_CONFIG = Symbol('MAIL_CONFIG');

// Sai cấu hình → ném lỗi, backend không khởi động.
export function resolveMailConfig(env: (key: string) => string | undefined): MailConfig {
  const read = (key: string) => env(key)?.trim() || undefined;
  const mode = read('MAIL_MODE') ?? 'log';
  if (mode === 'brevo') {
    const brevoApiKey = read('BREVO_API_KEY');
    const from = read('MAIL_FROM');
    if (!brevoApiKey) throw new Error('MAIL_MODE=brevo cần BREVO_API_KEY — xem docs/SETUP_CREDENTIALS.md.');
    if (!from) throw new Error('MAIL_MODE=brevo cần MAIL_FROM (email người gửi đã xác minh trên Brevo).');
    return { mode, brevoApiKey, from };
  }
  if (mode !== 'log') throw new Error(`MAIL_MODE phải là "log" hoặc "brevo" (đang là "${mode}").`);
  // Không bao giờ in mã OTP ra log của production.
  return read('NODE_ENV') === 'production' ? { mode: 'disabled' } : { mode: 'log' };
}
