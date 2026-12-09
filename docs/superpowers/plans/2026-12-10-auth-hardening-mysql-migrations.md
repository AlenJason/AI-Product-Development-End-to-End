# Giới hạn đăng nhập sai, thu hồi phiên, migration MySQL, tách Gemini, đồng bộ logo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thực hiện 4 cải thiện trong spec 10/12/2026, đồng bộ icon app theo logo `BrandLogo` của nhóm, thêm tuỳ chọn kiểm chứng chỉ TLS cho TiDB.

**Architecture:** Refactor Gemini trước (test cũ là lưới an toàn) → bộ migration MySQL riêng (baseline bỏ qua khi bảng đã có) → các bảng/cột mới (token_version, auth_rate_limits) đi qua migration cả SQLite lẫn MySQL → JWT `ver` + `RateLimitService` trong `src/auth/` → app Flutter xử lý 429 và token mới khi đổi mật khẩu → icon → tài liệu.

**Tech Stack:** NestJS 12 ESM, TypeORM 1.x (better-sqlite3, mysql2), vitest + supertest, MySQL 8 (CI service) / MySQL Homebrew local (DB tạm), Flutter 3.47.5, Swift + sips (icon).

**Spec:** `docs/superpowers/specs/2026-12-10-auth-hardening-mysql-migrations-design.md`

## Global Constraints

- Câu cho người dùng, comment bằng tiếng Việt; commit tiếng Việt không dấu; mỗi commit push ngay lên `origin/Thien-Main`; CI xanh → cập nhật PR #11.
- Không thêm dependency mới.
- Không lưu email/IP gốc trong `auth_rate_limits` (chỉ SHA-256).
- Giới hạn: `login:email+ip` 5/15 phút (chỉ đếm khi sai, đúng thì xoá), `login-ip:ip` 30/15 phút (khi sai), `forgot-ip:ip` 10/giờ (mọi request), `reset-ip:ip` 20/giờ (khi sai). 429 `{ statusCode: 429, message: 'Bạn thử quá nhiều lần. Vui lòng thử lại sau <n> phút.' }` + `Retry-After`.
- `RATE_LIMIT_AUTH=off` tắt; rỗng = bật; giá trị khác → không khởi động. `TRUST_PROXY_HOPS` số nguyên ≥ 0, mặc định 0.
- JWT `{ sub, ver }`; thiếu `ver` = 0. Câu 401: `'Phiên đăng nhập đã hết hiệu lực vì mật khẩu vừa thay đổi, vui lòng đăng nhập lại.'`
- `POST /auth/change-password` trả `{ message, access_token, user }`.
- MySQL: `synchronize: false`, `migrationsRun` theo `DATABASE_RUN_MIGRATIONS` (mặc định bật). Baseline bỏ qua khi `users` đã tồn tại.
- `DB_SSL_REJECT_UNAUTHORIZED=true` bật kiểm chứng chỉ; mặc định `false` (giữ hành vi deploy hiện tại).
- Test MySQL chỉ chạy khi có `TEST_MYSQL_URL`; local dùng DB tạm tạo/xoá theo từng app test, không đụng `retention_*`.
- Icon: nền `#16A34A` (AppColors.primary), ba ngôi sao trắng theo path Material `auto_awesome`.

## Review Focus

1. Người dùng sai 4 lần rồi đúng, sau đó sai tiếp → bộ đếm bắt đầu lại từ 0 (không bị khoá oan). Test ở Task 5.
2. Email viết hoa/khoảng trắng khác nhau (`" Minh@VKU.edu.vn"`) vẫn chung một khoá đếm với `minh@vku.edu.vn`. Test ở Task 5.
3. Token phát hành trước khi deploy (không có `ver`) vẫn dùng được với user có `token_version = 0`. Test ở Task 4.
4. Deploy lên DB do `synchronize` tạo, đã có dữ liệu → không lỗi "table already exists", dữ liệu còn nguyên. Test ở Task 3.
5. Đổi mật khẩu trên app → app vẫn đăng nhập (dùng token mới), lời gọi tiếp theo không 401. Test ở Task 6.

---

### Task 1: Tách phần dùng chung khỏi `gemini.service.ts`

**Files:**
- Create: `backend_api/src/plan/plan-prompt.ts` (chuyển nguyên văn: `TAG_LABEL`, `GOAL_LABEL`, `CATEGORY_HINT`, `MEAL_JSON_SHAPE`, `EXERCISE_JSON_SHAPE`, `planPromptExample`, `buildPlanPrompt`, `ingredientAvoidRule`, `exerciseAvoidRule`, `exerciseLevelRule`, `pregnancyRule`, `PROMPT_ROLE`, `WORKOUT_LANGUAGE_RULE`, `userDataBlock`, `MACRO_RULE`, `mealRules`, `ingredientCodeRules`, `exerciseCodeRules` và helper riêng của chúng)
- Create: `backend_api/src/plan/ai-budget.ts` (`AiBudget`, `AiTimeoutError`)
- Create: `backend_api/src/plan/provider-independence.spec.ts`
- Modify: `gemini.service.ts` (import từ hai file mới; `export { … } from './plan-prompt.js'` và `export type GeminiBudget = AiBudget; export const GeminiTimeoutError = AiTimeoutError` để test cũ không đổi), `ai-provider.ts`, `gemini-retry.ts`, `groq-plan.service.ts`, `adjust/adjust-prompts.ts`
- Delete: `backend_api/scripts/measure-gemini.mjs`, script `measure:gemini` trong `package.json`
- `ai_workspace`: `npm run experiment` đã chạy Groq (`scripts/test-groq-plan.mjs`); chỉ ghi rõ trong README của nó rằng `experiment:gemini:legacy` là thí nghiệm cũ cho provider phụ — không đổi code (spec mục 5 đã đạt).

**Interfaces:**
- Produces: `interface AiBudget { perCallMs: number; totalMs: number }`; `class AiTimeoutError extends Error { constructor(timeoutMs: number) }` (message giữ `Gemini không phản hồi sau ${timeoutMs} ms` → đổi thành `AI không phản hồi sau ${timeoutMs} ms`, name `'AiTimeoutError'`); `interface PlanAi { readonly providerName?: 'groq' | 'gemini'; readonly isConfigured: boolean; readonly budget: AiBudget; generateJson(prompt: string, timeoutMs: number): Promise<unknown>; generatePlanContent(…same signature as GeminiService…): Promise<unknown> }` (chữ ký copy đúng từ `GeminiService`).

- [ ] **Step 1: Test hỏng** — `provider-independence.spec.ts`:

```ts
import { readFileSync } from 'node:fs';

const shared = [
  'src/plan/ai-provider.ts',
  'src/plan/gemini-retry.ts',
  'src/plan/groq-plan.service.ts',
  'src/plan/adjust/adjust-prompts.ts',
  'src/plan/plan-prompt.ts',
  'src/plan/ai-budget.ts',
];

describe('code dùng chung không phụ thuộc provider Gemini', () => {
  it.each(shared)('%s không import gemini.service', (file) => {
    expect(readFileSync(file, 'utf8')).not.toMatch(/from '\.{1,2}\/(plan\/)?gemini\.service\.js'/);
  });
});
```

- [ ] **Step 2:** `npx vitest run src/plan/provider-independence.spec.ts` → FAIL (file chưa có / còn import).
- [ ] **Step 3:** Chuyển code như mục Files (cut/paste, không sửa nội dung prompt); cập nhật import; `gemini-retry.ts` dùng `AiBudget`/`AiTimeoutError` (`instanceof AiTimeoutError` vẫn đúng với lỗi cũ vì là cùng class qua alias).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm test && npm run test:e2e` → PASS (không test cũ nào phải sửa ngoài chuỗi message `Gemini không phản hồi` nếu có test so chuỗi — sửa theo message mới).
- [ ] **Step 5: Commit** `Tach prompt va budget dung chung khoi gemini.service, bo measure:gemini`.

### Task 2: Kiểm chứng chỉ TLS tuỳ chọn cho MySQL

**Files:** Modify `backend_api/src/database/data-source-options.ts`; Test `backend_api/src/database/data-source-options.spec.ts` (tạo nếu chưa có)

- [ ] **Step 1: Test hỏng:**

```ts
import { resolveDataSourceOptions } from './data-source-options.js';
const cfg = (env: Record<string, string>) => ({ get: (k: string) => env[k] }) as never;
it('DB_SSL mặc định không kiểm chứng chỉ (giữ hành vi deploy hiện tại)', () => {
  const o = resolveDataSourceOptions(cfg({ DB_TYPE: 'mysql', DB_SSL: 'true' })) as { ssl?: { rejectUnauthorized: boolean } };
  expect(o.ssl?.rejectUnauthorized).toBe(false);
});
it('DB_SSL_REJECT_UNAUTHORIZED=true bật kiểm chứng chỉ', () => {
  const o = resolveDataSourceOptions(cfg({ DB_TYPE: 'mysql', DB_SSL: 'true', DB_SSL_REJECT_UNAUTHORIZED: 'true' })) as { ssl?: { rejectUnauthorized: boolean } };
  expect(o.ssl?.rejectUnauthorized).toBe(true);
});
```

- [ ] **Step 2:** chạy → FAIL ở ca 2. **Step 3:** đọc biến, `rejectUnauthorized: verify`. **Step 4:** PASS + cổng kiểm. **Step 5: Commit** `Tuy chon DB_SSL_REJECT_UNAUTHORIZED cho ket noi TiDB`.

### Task 3: Migration MySQL (baseline giữ dữ liệu) + chạy e2e trên MySQL

**Files:**
- Create: `backend_api/src/database/migrations/mysql/1796200000000-mysql-baseline.ts`, `…/1796200000001-mysql-password-reset.ts` (bảng `password_reset_codes` + cột `users.password_reset_requested_at`)
- Create: `backend_api/src/database/migrations.mysql.spec.ts`
- Modify: `data-source-options.ts` (MySQL: `synchronize: false`, `migrations: MYSQL_MIGRATIONS`, `migrationsRun: env DATABASE_RUN_MIGRATIONS !== 'false'`), `test/test-app.ts` (khi `TEST_MYSQL_URL` có giá trị: tạo DB `smartfit_e2e_<hex>` mới, chạy app trên đó, xoá khi `close()`), `.github/workflows/backend.yml` (job `mysql`), `package.json` (`db:migrate`), Delete `scripts/sync-tidb-schema.mjs`
- Produces: `export const MYSQL_MIGRATIONS: Function[]` trong `data-source-options.ts`; `export function mysqlTestOptions(url: string, database: string): DataSourceOptions` trong `test/mysql-test-db.ts`.

- [ ] **Step 1: Sinh SQL baseline bằng TypeORM, không viết tay** — trên MySQL local: `mysql -uroot -e "CREATE DATABASE smartfit_mig_gen"`; script tạm trong scratchpad dựng `DataSource` MySQL với entities của `main@416f061` (lấy qua `git worktree add <scratchpad>/wt-416 416f061`, `npm ci && npm run build` trong đó) và in `await ds.driver.createSchemaBuilder().log()` → `upQueries`/`downQueries`. Dán vào baseline. Làm tương tự với entities hiện tại để lấy phần chênh (password reset) cho migration thứ hai. Xoá worktree và DB tạm sau khi xong.
- [ ] **Step 2: Test hỏng** — `migrations.mysql.spec.ts` (`describe.skipIf(!process.env.TEST_MYSQL_URL)`): mỗi test tạo DB `smartfit_mig_<hex>` rồi xoá:
  1. DB trống → `runMigrations()` → `ds.driver.createSchemaBuilder().log()` trả `upQueries` rỗng (schema khớp entities).
  2. Chạy baseline, chèn 1 user, `DELETE FROM migrations`, xoá bảng `password_reset_codes` và cột mới (mô phỏng DB `synchronize` cũ) → `runMigrations()` không lỗi, user còn nguyên, schema khớp entities.
  3. `undoLastMigration()` lặp tới hết → không còn bảng nào ngoài `migrations`.
- [ ] **Step 3:** `TEST_MYSQL_URL=mysql://root@127.0.0.1:3306 npx vitest run src/database/migrations.mysql.spec.ts` → FAIL (chưa có migration).
- [ ] **Step 4:** Viết baseline: `up()` = `if (await queryRunner.hasTable('users')) return;` rồi các câu SQL đã sinh; `down()` = các câu down. Migration thứ hai dùng `hasTable`/`hasColumn` không cần — chạy bình thường. Cập nhật `data-source-options.ts`.
- [ ] **Step 5:** Chạy lại → PASS. Thêm vào `test-app.ts` nhánh MySQL; chạy `TEST_MYSQL_URL=… npm run test:e2e` → PASS (lỗi khác dialect = sửa code, ledger).
- [ ] **Step 6:** CI: job `mysql` (`services: mysql: image mysql:8.4, env MYSQL_ALLOW_EMPTY_PASSWORD: 'yes'`, health-cmd `mysqladmin ping`), các bước `npm ci` → `npm run build` → `TEST_MYSQL_URL=mysql://root@127.0.0.1:3306 npx vitest run src/database/migrations.mysql.spec.ts` → `… npm run test:e2e`. `package.json`: `"db:migrate": "node scripts/db-migrate.mjs"` (dựng DataSource từ `dist/` theo env như app, `runMigrations()`, in danh sách đã chạy). Xoá `sync-tidb-schema.mjs`.
- [ ] **Step 7: Commit** `MySQL dung migration thay synchronize (baseline giu du lieu), CI chay e2e tren MySQL`.

### Task 4: `token_version` — thu hồi phiên khi đổi / đặt lại mật khẩu

**Files:** Modify `user.entity.ts` (`@Column({ type: 'integer', default: 0 }) token_version: number`), `auth.service.ts` (payload `{ sub, ver }`, `authenticate`, `changePassword`), `password-reset.service.ts` (tăng `token_version` cùng UPDATE đổi mật khẩu), `auth.controller.ts` (`change-password` trả `AuthResponseDto & { message }`), `dto/change-password.dto.ts` hoặc DTO response mới `ChangePasswordResponseDto`; Create SQLite migration `1796300000000-token-version.ts`, MySQL migration `mysql/1796300000000-mysql-token-version.ts`; Test `test/auth.e2e-spec.ts`, `password-reset.service.spec.ts`, `migrations.spec.ts` (+1 undo).

- [ ] **Step 1: Test hỏng (e2e):**
  1. Đăng ký → token A; đăng nhập lần 2 → token B; đổi mật khẩu bằng A → response có `access_token` C; gọi `GET /api/v1/me/profile` bằng B → 401 với câu ở Global Constraints; bằng C → 200.
  2. Quên mật khẩu → reset → token cũ 401, token từ reset 200.
  3. Token ký tay `{ sub: user.id }` (không `ver`, dùng `JwtService` của app) → 200 khi `token_version = 0`.
- [ ] **Step 2:** chạy → FAIL. **Step 3:** cài đặt; `resetPassword` dùng `this.users.increment` không được vì phải cùng câu UPDATE → `update(User, { id }, { password_hash, token_version: () => 'token_version + 1' })`. **Step 4:** cổng kiểm backend + `TEST_MYSQL_URL` migrations. **Step 5: Commit** `Doi/dat lai mat khau thu hoi moi phien cu (token_version), change-password tra token moi`.

### Task 5: Giới hạn đăng nhập sai / gửi mã

**Files:** Create `src/database/entities/auth-rate-limit.entity.ts`, `src/auth/rate-limit/rate-limit.service.ts`, `src/auth/rate-limit/rate-limit-config.ts`, `src/auth/rate-limit/client-ip.ts`, migrations SQLite `1796400000000-auth-rate-limits.ts` + MySQL `mysql/1796400000000-mysql-auth-rate-limits.ts`; Modify `auth.controller.ts` (`@Req()` lấy IP, gọi service trước/sau), `auth.module.ts`, `app.setup.ts` (`trust proxy`), `test/test-app.ts` (pin `RATE_LIMIT_AUTH: 'off'`, `TRUST_PROXY_HOPS: ''`); Test `rate-limit.service.spec.ts`, `client-ip.spec.ts`, `rate-limit-config.spec.ts`, `test/rate-limit.e2e-spec.ts`.

**Interfaces:**
- `class RateLimitService { hit(key: string, limit: number, windowMs: number): Promise<{ allowed: boolean; retryAfterSeconds: number }>; peek(key, limit, windowMs): Promise<same>; reset(key: string): Promise<void> }` — `key` gốc được băm SHA-256 bên trong.
- `normalizeIp(ip: string | undefined): string` — `::ffff:1.2.3.4` → `1.2.3.4`; IPv6 → 4 nhóm đầu + `::/64`; rỗng → `unknown`.
- `resolveRateLimitConfig(env): { enabled: boolean; trustProxyHops: number }`.
- `class TooManyAttemptsException extends HttpException` (429, đặt header `Retry-After` qua `@Res({ passthrough: true })` trong controller).

- [ ] **Step 1: Test hỏng (unit service, SQLite memory + clock giả):** 5 hit trong cửa sổ → hit thứ 6 `allowed: false`, `retryAfterSeconds` = phần còn lại của cửa sổ; qua cửa sổ → `allowed` lại; `reset` xoá; 20 `hit` song song (`Promise.all`) → đúng 20 lượt được đếm (atomic); khoá lưu trong DB là hex 64 ký tự, không chứa email.
- [ ] **Step 2: Test hỏng (e2e, `RATE_LIMIT_AUTH` rỗng):** 5 lần login sai → lần 6 (kể cả mật khẩu đúng) 429 + `Retry-After` + câu tiếng Việt; email `' Minh@VKU.edu.vn'` dùng chung khoá; sai 4 lần → đúng → sai 4 lần nữa → vẫn chưa bị 429 (Review Focus 1); IP khác (header `X-Forwarded-For` với `TRUST_PROXY_HOPS=1`) không bị ảnh hưởng; 11 lần `/forgot` từ cùng IP → lần 11 429.
- [ ] **Step 3:** chạy → FAIL. **Step 4:** cài đặt; upsert: SQLite `INSERT INTO auth_rate_limits(key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END, window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END`, rồi `SELECT`; MySQL `INSERT … ON DUPLICATE KEY UPDATE` cùng logic (thứ tự gán: tính `count` trước `window_start`). **Step 5:** cổng kiểm backend (+MySQL e2e). **Step 6: Commit** `Gioi han dang nhap sai va gui ma quen mat khau (429, bo dem trong DB)`.

### Task 6: App — 429 và token mới khi đổi mật khẩu

**Files:** Modify `frontend_app/lib/services/api_exception.dart` (`TooManyRequestsException`), `api_client.dart` (case 429 dùng `message` server; `changePassword` trả `AuthResult`), `auth_provider.dart` (`changePassword` lưu token/user mới), `test/fake_backend.dart` (`change-password` trả `auth_login` fixture + `message`), fixture `test/fixtures/error_429.json`; Test `test/services/api_client_test.dart`, `test/providers/auth_provider_test.dart`, `test/screens/auth_login_test.dart`.

- [ ] **Step 1: Test hỏng:** `api_client_test`: 429 → `TooManyRequestsException` với đúng câu server; `auth_provider_test`: sau `changePassword` → `prefs` chứa token mới từ response và request kế tiếp gửi `Authorization: Bearer <token mới>`; widget: login trả 429 → bảng đăng nhập hiện câu 429.
- [ ] **Step 2:** FAIL. **Step 3:** cài đặt. **Step 4:** `flutter analyze && flutter test` PASS. **Step 5: Commit** `App: bao 429 dung cau may chu, luu token moi sau khi doi mat khau`.

### Task 7: Đồng bộ icon theo logo `BrandLogo`

**Files:** Modify `frontend_app/tool/make_icon.swift` (vẽ nền `#16A34A` + path `auto_awesome`), `android/app/src/main/res/values/colors.xml` (`ic_launcher_background` `#16A34A`), chạy `tool/update_icons.sh` (ghi đè PNG Android/iOS/macOS/web).

- [ ] **Step 1:** Path SVG Material `auto_awesome` (viewBox 24): `M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z` → dựng `CGMutablePath` bằng các điểm tuyệt đối tương ứng, lật trục y, scale vào ô `box`.
- [ ] **Step 2:** `cd frontend_app && tool/update_icons.sh` → mở `assets/icon/icon.png` xem bằng mắt (Read ảnh) so với `BrandLogo`.
- [ ] **Step 3:** `flutter build apk --release --dart-define=API_BASE_URL=http://10.0.2.2:3000`, cài lên emulator, chụp launcher + splash → lưu `docs/acceptance/2026-12-10/android-launcher-brandlogo.png`, `android-splash-brandlogo.png`.
- [ ] **Step 4:** `flutter analyze && flutter test` PASS. **Step 5: Commit** `Icon va splash theo logo BrandLogo cua nhom (nen xanh, ngoi sao)`.

### Task 8: Tài liệu, BRD 2.8.0, PLAN, checklist

- [ ] BRD 2.8.0: NFR-5 (giới hạn đăng nhập sai, thu hồi phiên), mục 6.3 (`change-password` trả token, 429), bỏ dòng "giới hạn đã chấp nhận" đã xử lý.
- [ ] PLAN: thêm task 8.7 (rate limit), 8.8 (token_version), 3.10 (migration MySQL), 1.5 (tách Gemini), cập nhật 6.8 (logo đồng bộ); dashboard.
- [ ] `DEPLOY_CHECKLIST.md`: sao lưu TiDB trước lần deploy đầu có migration; `TRUST_PROXY_HOPS=1` trên Render; thử `DB_SSL_REJECT_UNAUTHORIZED=true`; xoá dùng `sync-tidb-schema.mjs`, thay bằng migration tự chạy khi khởi động.
- [ ] `render.yaml`: thêm `TRUST_PROXY_HOPS: "1"`. `.env.example`: các biến mới. `CLAUDE.md`, README changelog v2.8.0, `SETUP_CREDENTIALS.md` (DB_SSL_REJECT_UNAUTHORIZED).
- [ ] **Commit** `Tai lieu, BRD 2.8.0, PLAN cho gioi han dang nhap, thu hoi phien, migration MySQL`.

### Task 9: Xác minh, review, PR, báo cáo

- [ ] Cổng kiểm đầy đủ backend (SQLite + `TEST_MYSQL_URL`) và Flutter; CI (Backend, MySQL, Frontend) success trên commit cuối.
- [ ] Self-review toàn nhánh theo `code-reviewer.md` và Review Focus; lỗi Critical/Important sửa bằng TDD.
- [ ] Cập nhật mô tả PR #11, trang báo cáo artifact.
