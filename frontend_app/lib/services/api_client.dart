import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../models/api/account.dart';
import '../models/api/json_read.dart';
import '../models/api/meal_plan.dart';
import '../models/api/profile.dart';
import 'api_exception.dart';

// Gọi backend_api (BRD mục 6). Mọi lỗi thành ApiException. Không bao giờ in request/response ra log:
// body chứa hồ sơ và `restrictions` — dữ liệu sức khoẻ (NFR-7, #12).
class ApiClient {
  ApiClient({
    required this.baseUrl,
    http.Client? httpClient,
    this.planTimeout = const Duration(seconds: 105),
    this.requestTimeout = const Duration(seconds: 60),
  }) : _http = httpClient ?? http.Client();

  // Không có dấu / ở cuối (resolveApiBaseUrl() đã bỏ).
  final String baseUrl;
  final http.Client _http;

  // Groq defaults to a 90s total budget; leave time for validation, history and HTTP.
  final Duration planTimeout;
  final Duration requestTimeout;

  // JWT của backend (AuthProvider đặt). null → gọi như khách.
  String? accessToken;

  // Gọi khi server trả 401 cho một request có gửi token — AuthProvider đăng xuất.
  void Function()? onUnauthorized;

  Future<HealthStatus> health() => _send('GET', '/health', HealthStatus.fromJson);

  Future<MealPlan> generatePlan(Profile profile) =>
      _send('POST', '/api/v1/generate-plan', MealPlan.fromJson, body: profile.toJson(), timeout: planTimeout);

  Future<MealPlan> swapMeal(Profile profile, MealPlan plan, String mealId, {String? costTier}) => _send(
        'POST',
        '/api/v1/meals/swap',
        _planIn,
        body: {
          'profile': profile.toJson(),
          'plan': plan.toJson(),
          'meal_id': mealId,
          'cost_tier': ?costTier,
        },
        timeout: planTimeout,
      );

  Future<MealPlan> swapExercise(Profile profile, MealPlan plan, String exerciseId) => _send(
        'POST',
        '/api/v1/exercises/swap',
        _planIn,
        body: {'profile': profile.toJson(), 'plan': plan.toJson(), 'exercise_id': exerciseId},
        timeout: planTimeout,
      );

  Future<FeedbackResult> submitFeedback(Profile profile, MealPlan plan, FeedbackAnswers answers) => _send(
        'POST',
        '/api/v1/feedback',
        FeedbackResult.fromJson,
        body: {'profile': profile.toJson(), 'plan': plan.toJson(), ...answers.toJson()},
        timeout: planTimeout,
      );

  // `idToken`: Google ID token, hoặc "mock:<email>" khi backend chạy AUTH_MODE=mock.
  Future<AuthResult> loginWithGoogle(String idToken) =>
      _send('POST', '/api/v1/auth/google', AuthResult.fromJson, body: {'id_token': idToken}, authorize: false);

  Future<AuthResult> register({
    required String email,
    required String name,
    required String password,
  }) => _send(
    'POST',
    '/api/v1/auth/register',
    AuthResult.fromJson,
    body: {'email': email, 'name': name, 'password': password},
    authorize: false,
  );

  Future<AuthResult> login({
    required String email,
    required String password,
  }) => _send(
    'POST',
    '/api/v1/auth/login',
    AuthResult.fromJson,
    body: {'email': email, 'password': password},
    authorize: false,
  );

  // Máy chủ đăng xuất mọi phiên cũ và trả token mới cho máy đang đổi.
  Future<AuthResult> changePassword({
    required String currentPassword,
    required String newPassword,
  }) => _send(
    'POST',
    '/api/v1/auth/change-password',
    AuthResult.fromJson,
    body: {
      'current_password': currentPassword,
      'new_password': newPassword,
    },
  );

  // Luôn trả cùng một câu dù email có tài khoản hay không; kết quả là số giây phải chờ trước khi gửi lại.
  Future<int> forgotPassword(String email) => _send(
    'POST',
    '/api/v1/auth/password/forgot',
    (json) => readInt(json, 'resend_after_seconds'),
    body: {'email': email},
    authorize: false,
  );

  Future<AuthResult> resetPassword({
    required String email,
    required String code,
    required String newPassword,
  }) => _send(
    'POST',
    '/api/v1/auth/password/reset',
    AuthResult.fromJson,
    body: {'email': email, 'code': code, 'new_password': newPassword},
    authorize: false,
  );

  Future<void> deleteAccount() => _send('DELETE', '/api/v1/me', (_) {});

  Future<Profile?> getProfile() => _send(
        'GET',
        '/api/v1/me/profile',
        (json) {
          final p = json['profile'];
          return p is Map<String, dynamic> ? Profile.fromJson(p) : null;
        },
      );

  Future<void> updateProfile(Profile profile) => _send(
        'PUT',
        '/api/v1/me/profile',
        (_) {},
        body: profile.toJson(),
      );

  Future<List<PlanSummary>> history() => _send('GET', '/api/v1/plans/history', planSummariesFromJson);

  Future<MealPlan> historyPlan(String id) =>
      _send('GET', '/api/v1/plans/history/${Uri.encodeComponent(id)}', MealPlan.fromJson);

  void close() => _http.close();

  static MealPlan _planIn(Json json) => MealPlan.fromJson(readMap(json['plan'], 'plan'));

  // `parse` chạy trong khối bắt FormatException: body sai hợp đồng → ServerException, không lọt lỗi parse ra UI.
  Future<T> _send<T>(
    String method,
    String path,
    T Function(Json json) parse, {
    Json? body,
    Duration? timeout,
    bool authorize = true,
  }) async {
    final token = authorize ? accessToken : null;
    final request = http.Request(method, Uri.parse('$baseUrl$path'))..headers['Accept'] = 'application/json';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json; charset=utf-8';
      request.bodyBytes = utf8.encode(jsonEncode(body));
    }

    final http.Response response;
    try {
      response = await _http.send(request).then(http.Response.fromStream).timeout(timeout ?? requestTimeout);
    } on TimeoutException {
      throw const ApiTimeoutException();
    } on http.ClientException {
      throw const NetworkException();
    }

    final status = response.statusCode;
    try {
      if (status == 204) return parse(const {});
      final decoded = response.bodyBytes.isEmpty ? null : jsonDecode(utf8.decode(response.bodyBytes));
      if (status >= 200 && status < 300) return parse(readMap(decoded, 'response'));
      throw _errorFor(status, decoded is Map ? decoded['message'] : null, sentToken: token != null);
    } on FormatException {
      throw ServerException(status);
    }
  }

  ApiException _errorFor(int status, Object? message, {required bool sentToken}) {
    switch (status) {
      case 400:
        // Một câu = câu tiếng Việt máy chủ viết cho người dùng; danh sách = lỗi class-validator (tiếng Anh) → câu chung.
        return switch (message) {
          String text => ValidationException([text], text),
          List<Object?> list => ValidationException(list.whereType<String>().toList(growable: false)),
          _ => const ValidationException([]),
        };
      case 401:
        if (sentToken) {
          onUnauthorized?.call();
          return const UnauthorizedException();
        }
        return message is String ? UnauthorizedException(message) : const UnauthorizedException();
      case 429:
        return message is String ? TooManyRequestsException(message) : const TooManyRequestsException();
      case 404:
        return const NotFoundException();
      case 409:
        return message is String ? PlanOutdatedException(message) : const PlanOutdatedException();
      case 422:
        return message is String ? NoReplacementException(message) : const NoReplacementException();
      default:
        return ServerException(status);
    }
  }
}

