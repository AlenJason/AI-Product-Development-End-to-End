import type { AiBudget } from './ai-budget.js';
import type { CreatePlanDto } from './dto/create-plan.dto.js';
import type { DailyTargetDto } from './dto/meal-plan-response.dto.js';

// One selected instance for all tasks (Groq mặc định, Gemini tuỳ chọn). GeminiService remains a compatibility
// alias in PlanModule; its token name does not identify the runtime provider.
export const PLAN_AI = Symbol('PLAN_AI');
export interface PlanAi {
  readonly providerName?: 'groq' | 'gemini';
  readonly isConfigured: boolean;
  readonly budget: AiBudget;
  // Trả JSON thô; kiểm tra hợp đồng là việc của nơi gọi.
  generateJson(prompt: string, timeoutMs?: number): Promise<unknown>;
  generatePlanContent(
    profile: CreatePlanDto,
    target: DailyTargetDto,
    feedbackNote?: string,
    timeoutMs?: number,
  ): Promise<unknown>;
}

export type AiTask = 'meal-swap' | 'exercise-swap' | 'feedback-meals';
export function taskSourceWarning(
  ai: PlanAi,
  task: AiTask,
  success: boolean,
): string[] {
  // Preserve legacy Gemini response fixtures. source describes the initial
  // plan; these warnings describe ONLY the latest adjustment, not every item.
  if (ai.providerName !== 'groq') return [];
  return [
    `[AI:${task}:${success ? 'groq' : 'fallback'}] ${success ? 'Groq đã tạo điều chỉnh hợp lệ.' : 'Không có kết quả Groq hợp lệ; dùng phương án dự phòng đã kiểm tra.'}`,
  ];
}
