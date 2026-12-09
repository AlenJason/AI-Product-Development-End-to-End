import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiError,
  GoogleGenAI,
  ThinkingLevel,
  type ThinkingConfig,
} from '@google/genai';
import type { CreatePlanDto } from './dto/create-plan.dto.js';
import type { DailyTargetDto } from './dto/meal-plan-response.dto.js';
import { type AiBudget, AiTimeoutError } from './ai-budget.js';
import { buildPlanPrompt } from './plan-prompt.js';

// Provider phụ (PLAN_AI_PROVIDER=gemini); mặc định là Groq. Prompt dùng chung nằm ở plan-prompt.ts.
// Giữ tên cũ cho code và test đang dùng.
export type GeminiBudget = AiBudget;
export { AiTimeoutError as GeminiTimeoutError } from './ai-budget.js';
export * from './plan-prompt.js';

// Đo với Gemini thật (2026-09-24, `npm run measure:gemini`, gemini-3.5-flash): tạo plan 37–42 s khi model tự suy nghĩ
// (~7000 token suy nghĩ), 18–27 s ở mức low, 8–13 s khi tắt; đổi món 13 / 8 / 3 s. 15 s cũ khiến gần như mọi lần gọi
// hết giờ. Tắt suy nghĩ + prompt ghi rõ danh sách cần tránh: 2/3 plan đạt ngay, lần gọi lại vẫn nằm trong 40 s.
const DEFAULT_MODEL = 'gemini-3.5-flash';
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_TOTAL_TIMEOUT_MS = 40_000;

// Mức "suy nghĩ" trước khi trả lời — quyết định phần lớn thời gian chờ (GEMINI_THINKING).
export enum GeminiThinking {
  DEFAULT = 'default',
  LOW = 'low',
  OFF = 'off',
}
const DEFAULT_THINKING = GeminiThinking.OFF;
const THINKING_CONFIG: Record<GeminiThinking, ThinkingConfig | undefined> = {
  [GeminiThinking.DEFAULT]: undefined,
  [GeminiThinking.LOW]: { thinkingLevel: ThinkingLevel.LOW },
  [GeminiThinking.OFF]: { thinkingBudget: 0 },
};


// Hết giờ có hai dạng: SDK tự ngắt (AbortError), hoặc Google cắt trước — SDK gửi httpOptions.timeout lên server
// qua header X-Server-Timeout, và Google trả 504 DEADLINE_EXCEEDED ngay trước lúc SDK kịp ngắt. Đo ngày
// 27/09/2026: cả hai lần hết giờ đều ở dạng 504, nên trước đây backend vẫn gọi lại và người dùng chờ 34 s thay vì 20 s.
function isTimeout(error: unknown): boolean {
  return (
    (error instanceof Error && error.name === 'AbortError') ||
    (error instanceof ApiError && error.status === 504)
  );
}

@Injectable()
export class GeminiService {
  readonly providerName = 'gemini' as const;
  private readonly client: GoogleGenAI | null;
  private readonly model: string;
  private readonly thinking: ThinkingConfig | undefined;
  readonly budget: AiBudget;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    this.model = this.config.get<string>('GEMINI_MODEL') || DEFAULT_MODEL;
    this.thinking =
      THINKING_CONFIG[
        parseThinking(this.config.get<string>('GEMINI_THINKING'))
      ];
    const perCallMs =
      Number(this.config.get<string>('GEMINI_TIMEOUT_MS')) ||
      DEFAULT_TIMEOUT_MS;
    const totalMs =
      Number(this.config.get<string>('GEMINI_TOTAL_TIMEOUT_MS')) ||
      DEFAULT_TOTAL_TIMEOUT_MS;
    this.budget = { perCallMs, totalMs: Math.max(totalMs, perCallMs) };
    // Chỉ để trỏ SDK sang server Gemini giả khi test; production để trống.
    const baseUrl = this.config.get<string>('GEMINI_BASE_URL');
    this.client = apiKey
      ? new GoogleGenAI({
          apiKey,
          ...(baseUrl ? { httpOptions: { baseUrl } } : {}),
        })
      : null;
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  generatePlanContent(
    profile: CreatePlanDto,
    target: DailyTargetDto,
    feedbackNote?: string,
    timeoutMs?: number,
  ): Promise<unknown> {
    return this.generateJson(
      buildPlanPrompt(profile, target, feedbackNote),
      timeoutMs,
    );
  }

  // Trả JSON thô; kiểm tra hợp đồng là việc của nơi gọi.
  // Cố ý không truyền retryOptions: bật lên thì SDK tự gọi lại tới 5 lần, chờ tới 60 giây.
  async generateJson(
    prompt: string,
    timeoutMs: number = this.budget.perCallMs,
  ): Promise<unknown> {
    if (!this.client) {
      throw new Error('GEMINI_API_KEY chưa được cấu hình trong .env');
    }

    let text: string | undefined;
    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          httpOptions: { timeout: timeoutMs },
          ...(this.thinking ? { thinkingConfig: this.thinking } : {}),
        },
      });
      text = response.text;
    } catch (error) {
      if (isTimeout(error)) {
        throw new AiTimeoutError(timeoutMs, 'Gemini');
      }
      throw error;
    }

    if (!text) {
      throw new Error('Gemini trả về response rỗng');
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      // Không đẩy lỗi gốc ra ngoài: thông báo của JSON.parse trích một đoạn nội dung Gemini trả về (NFR-7).
      throw new Error('Gemini trả về chuỗi không phải JSON hợp lệ');
    }
  }
}

function parseThinking(value: string | undefined): GeminiThinking {
  const level = value?.trim() || DEFAULT_THINKING;
  if (!(Object.values(GeminiThinking) as string[]).includes(level)) {
    throw new Error(
      `GEMINI_THINKING phải là ${Object.values(GeminiThinking).join(' | ')} (đang là "${level}").`,
    );
  }
  return level as GeminiThinking;
}
