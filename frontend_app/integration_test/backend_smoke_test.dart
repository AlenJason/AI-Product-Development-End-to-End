// Chạy tay, không chạy trong CI: gọi backend_api THẬT từ thiết bị (PLAN task 5.10, 6.7).
// 1. cd backend_api && npm run start:dev   (chế độ mock, không cần GROQ_API_KEY; MAIL_MODE=log in mã ra console)
// 2. cd frontend_app && flutter test integration_test -d macos   (hoặc -d emulator-5554; Android tự dùng 10.0.2.2)
// Tạo một tài khoản tạm theo thời gian chạy rồi xoá nó ở cuối.
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:my_ai_app/config/api_config.dart';
import 'package:my_ai_app/models/api/account.dart';
import 'package:my_ai_app/models/api/profile.dart';
import 'package:my_ai_app/services/api_client.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  test('app ↔ backend thật: đăng ký, tạo plan, đổi món, feedback, lịch sử, quên mật khẩu, xoá tài khoản', () async {
    final api = ApiClient(baseUrl: resolveApiBaseUrl());
    addTearDown(api.close);

    final health = await api.health();
    expect(health.status, 'ok');

    final email = 'smoke${DateTime.now().millisecondsSinceEpoch}@vku.edu.vn';
    final auth = await api.register(email: email, name: 'Smoke Test', password: 'smoke123');
    api.accessToken = auth.accessToken;
    expect(auth.user.email, email);

    final profile = Profile.fromJson({
      'age': 22,
      'gender': 'female',
      'height_cm': 168,
      'weight_kg': 62,
      'activity_level': 'light',
      'goal': 'maintain',
      'pregnant_or_breastfeeding': false,
      'restrictions': {'allergies': '', 'injuries': '', 'health_conditions': ''},
    });
    final plan = await api.generatePlan(profile);
    expect(plan.days, hasLength(3));

    final swapped = await api.swapMeal(profile, plan, plan.days.first.meals.first.mealId);
    expect(swapped.planId, plan.planId);

    final feedback = await api.submitFeedback(
      profile,
      swapped,
      FeedbackAnswers.fromJson({
        'day_number': 1,
        'intensity': 'moderate',
        'body_states': ['normal'],
        'eating': 'on_plan',
      }),
    );
    expect(feedback.plan.planId, plan.planId);

    final history = await api.history();
    expect(history.map((item) => item.id), contains(plan.planId));

    expect(await api.forgotPassword(email), 60);

    await api.deleteAccount();
  }, timeout: const Timeout(Duration(minutes: 3)));
}
