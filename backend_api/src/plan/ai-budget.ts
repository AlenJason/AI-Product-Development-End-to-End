// Giới hạn thời gian chung cho mọi provider AI (Groq, Gemini).
export interface AiBudget {
  // Giới hạn một lần gọi.
  perCallMs: number;
  // Giới hạn cả lần đầu lẫn lần gọi lại: người dùng không bao giờ chờ AI lâu hơn con số này.
  totalMs: number;
}

// Hết giờ khi gọi AI — generateWithRetry() không gọi lại sau lỗi này.
export class AiTimeoutError extends Error {
  constructor(timeoutMs: number, provider = 'AI') {
    super(`${provider} không phản hồi sau ${timeoutMs} ms`);
    this.name = 'AiTimeoutError';
  }
}
