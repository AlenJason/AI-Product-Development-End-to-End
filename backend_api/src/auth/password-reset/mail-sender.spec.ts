import { BrevoMailSender } from './mail-sender.js';

describe('BrevoMailSender', () => {
  it('posts the code to the Brevo transactional email API', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    await new BrevoMailSender('key', 'no-reply@smartfit.vn', fetchFn).sendResetCode('minh@vku.edu.vn', '123456');
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers['api-key']).toBe('key');
    const body = JSON.parse(init.body as string) as Record<string, any>;
    expect(body.to).toEqual([{ email: 'minh@vku.edu.vn' }]);
    expect(body.sender.email).toBe('no-reply@smartfit.vn');
    expect(body.subject).toContain('SmartFit');
    expect(body.htmlContent).toContain('123456');
    expect(body.htmlContent).toContain('10 phút');
  });

  it('throws an error without the email or the code when Brevo refuses', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('bad key', { status: 401 }));
    const error = await new BrevoMailSender('key', 'a@b.vn', fetchFn)
      .sendResetCode('minh@vku.edu.vn', '123456')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toContain('401');
    expect(String(error)).not.toMatch(/minh|123456/);
  });
});
