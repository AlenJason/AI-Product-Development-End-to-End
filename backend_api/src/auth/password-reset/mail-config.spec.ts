import { resolveMailConfig } from './mail-config.js';

const resolve = (env: Record<string, string>) => resolveMailConfig((key) => env[key]);

describe('resolveMailConfig', () => {
  it('defaults to log outside production', () => {
    expect(resolve({}).mode).toBe('log');
  });

  it('is disabled in production without a mail provider', () => {
    expect(resolve({ NODE_ENV: 'production' }).mode).toBe('disabled');
  });

  it('never logs codes in production: MAIL_MODE=log there means disabled', () => {
    expect(resolve({ NODE_ENV: 'production', MAIL_MODE: 'log' }).mode).toBe('disabled');
  });

  it.each([
    ['brevo without a key', { MAIL_MODE: 'brevo', MAIL_FROM: 'a@b.vn' }, /BREVO_API_KEY/],
    ['brevo without a sender', { MAIL_MODE: 'brevo', BREVO_API_KEY: 'k' }, /MAIL_FROM/],
    ['an unknown mode', { MAIL_MODE: 'smtp' }, /MAIL_MODE/],
  ])('refuses to start with %s', (_label, env, message) => {
    expect(() => resolve(env)).toThrow(message);
  });

  it('accepts a complete Brevo config, also in production', () => {
    expect(resolve({ NODE_ENV: 'production', MAIL_MODE: ' brevo ', BREVO_API_KEY: 'k', MAIL_FROM: 'a@b.vn' })).toEqual({
      mode: 'brevo',
      brevoApiKey: 'k',
      from: 'a@b.vn',
    });
  });
});
