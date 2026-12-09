import { existsSync, readFileSync } from 'node:fs';

// Groq là provider mặc định; Gemini chỉ là provider phụ. Code dùng chung không được kéo theo gemini.service.ts.
const shared = [
  'src/plan/ai-provider.ts',
  'src/plan/gemini-retry.ts',
  'src/plan/groq-plan.service.ts',
  'src/plan/adjust/adjust-prompts.ts',
  'src/plan/plan-prompt.ts',
  'src/plan/ai-budget.ts',
];

describe('code dùng chung không phụ thuộc provider Gemini', () => {
  it.each(shared)('%s tồn tại và không import gemini.service', (file) => {
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).not.toMatch(/gemini\.service\.js'/);
  });
});
