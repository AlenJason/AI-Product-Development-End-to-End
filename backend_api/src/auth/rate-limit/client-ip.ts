import { isIPv6 } from 'node:net';

// Khoá đếm theo IP: IPv4 giữ nguyên (kể cả dạng ::ffff:a.b.c.d), IPv6 gộp theo /64 — một máy thường có cả dải /64,
// đếm từng địa chỉ thì đổi địa chỉ là né được giới hạn.
export function normalizeIp(ip: string | undefined): string {
  const value = ip?.trim().toLowerCase() ?? '';
  if (!value) return 'unknown';
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(value);
  if (mapped) return mapped[1];
  if (!isIPv6(value)) return value;
  const [head, tail = ''] = value.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
