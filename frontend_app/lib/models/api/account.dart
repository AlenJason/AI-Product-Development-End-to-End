import 'codes.dart';
import 'json_read.dart';
import 'meal_plan.dart';

// Đăng nhập, lịch sử, feedback, /health (BRD 6.3, 6.4).

class AuthUser {
  const AuthUser({required this.id, required this.email, required this.name});

  final String id;
  final String email;
  final String name;

  factory AuthUser.fromJson(Json json) => AuthUser(
    id: readString(json, 'id'),
    email: readString(json, 'email'),
    name: readString(json, 'name'),
  );

  Json toJson() => {'id': id, 'email': email, 'name': name};
}

class AuthResult {
  const AuthResult({required this.accessToken, required this.user});

  final String accessToken;
  final AuthUser user;

  factory AuthResult.fromJson(Json json) => AuthResult(
    accessToken: readString(json, 'access_token'),
    user: AuthUser.fromJson(readMap(json['user'], 'user')),
  );

  Json toJson() => {'access_token': accessToken, 'user': user.toJson()};
}

class PlanSummary {
  const PlanSummary({
    required this.id,
    required this.createdAt,
    required this.targetCalories,
  });

  final String id;
  final DateTime createdAt;
  final num targetCalories;

  factory PlanSummary.fromJson(Json json) {
    final createdAt = DateTime.tryParse(readString(json, 'created_at'));
    if (createdAt == null) {
      throw const FormatException('"created_at" phải là thời điểm ISO 8601');
    }
    return PlanSummary(
      id: readString(json, 'id'),
      createdAt: createdAt.toUtc(),
      targetCalories: readNum(json, 'target_calories'),
    );
  }

  Json toJson() => {
    'id': id,
    'created_at': createdAt.toUtc().toIso8601String(),
    'target_calories': targetCalories,
  };
}

List<PlanSummary> planSummariesFromJson(Json json) => readList(
  json,
  'plans',
  (item) => PlanSummary.fromJson(readMap(item, 'plans[]')),
);

class FeedbackResult {
  const FeedbackResult({required this.plan, this.safetyWarning});

  final MealPlan plan;
  // Khác null khi người dùng báo dấu hiệu nguy hiểm (chóng mặt, khó thở, đau ngực) — app phải hiện nổi bật.
  final String? safetyWarning;

  factory FeedbackResult.fromJson(Json json) {
    final warning = json['safety_warning'];
    return FeedbackResult(
      plan: MealPlan.fromJson(readMap(json['plan'], 'plan')),
      safetyWarning: warning == null
          ? null
          : readString(readMap(warning, 'safety_warning'), 'message'),
    );
  }

  Json toJson() => {
    'plan': plan.toJson(),
    'safety_warning': safetyWarning == null ? null : {'message': safetyWarning},
  };
}

class HealthStatus {
  const HealthStatus({
    required this.status,
    required this.gemini,
    required this.authMode,
    this.aiProvider,
    this.aiStatus,
    this.googleLogin,
    this.passwordReset,
  });

  final String status;
  // "configured" | "fallback" — backend đang dùng Gemini thật hay dữ liệu mẫu.
  final String gemini;
  // "mock" | "google".
  final String authMode;
  final String? aiProvider;
  final String? aiStatus;
  // "enabled" | "mock" (chỉ khi phát triển) | "disabled" — nút Google chỉ hiện khi "enabled".
  final String? googleLogin;
  // "enabled" | "disabled" — máy chủ đã cấu hình gửi email mã quên mật khẩu hay chưa.
  final String? passwordReset;

  factory HealthStatus.fromJson(Json json) => HealthStatus(
    status: readString(json, 'status'),
    gemini: readString(json, 'gemini'),
    authMode: readString(json, 'auth_mode'),
    aiProvider: json['ai_provider'] == null
        ? null
        : readString(json, 'ai_provider'),
    aiStatus: json['ai_status'] == null ? null : readString(json, 'ai_status'),
    googleLogin: json['google_login'] == null ? null : readString(json, 'google_login'),
    passwordReset: json['password_reset'] == null ? null : readString(json, 'password_reset'),
  );

  Json toJson() => {
    'status': status,
    'gemini': gemini,
    'auth_mode': authMode,
    if (aiProvider != null) 'ai_provider': aiProvider,
    if (aiStatus != null) 'ai_status': aiStatus,
    if (googleLogin != null) 'google_login': googleLogin,
    if (passwordReset != null) 'password_reset': passwordReset,
  };
}

// Câu trả lời bảng feedback cuối ngày (BRD 6.4).
class FeedbackAnswers {
  factory FeedbackAnswers.fromJson(Json json) {
    final day = readInt(json, 'day_number');
    final states = readList(
      json,
      'body_states',
      (v) => readCode({'state': v}, 'state', BodyState.values, (e) => e.code),
    ).toSet();
    if (day < 1 || day > 3 || states.isEmpty) {
      throw const FormatException('Phản hồi không hợp lệ');
    }
    return FeedbackAnswers(
      dayNumber: day,
      intensity: readCode(json, 'intensity', Intensity.values, (e) => e.code),
      bodyStates: states,
      eating: readCode(json, 'eating', Eating.values, (e) => e.code),
    );
  }
  const FeedbackAnswers({
    required this.dayNumber,
    required this.intensity,
    required this.bodyStates,
    required this.eating,
  });

  final int dayNumber;
  final Intensity intensity;
  final Set<BodyState> bodyStates;
  final Eating eating;

  Json toJson() => {
    'day_number': dayNumber,
    'intensity': intensity.code,
    'body_states': bodyStates.map((state) => state.code).toList(),
    'eating': eating.code,
  };
}
