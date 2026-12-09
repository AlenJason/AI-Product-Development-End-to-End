import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/api/account.dart';
import '../models/api/json_read.dart';
import '../models/api/meal_plan.dart';
import '../models/api/profile.dart';
import '../services/api_client.dart';
import '../services/api_exception.dart';
import '../services/google_auth.dart';

// Đăng nhập (BRD FR-6, 6.3). Không đăng nhập vẫn dùng đủ tính năng như khách; đăng nhập để lưu lịch sử plan trên DB localhost.
// JWT (7 ngày) lưu trong shared_preferences như BRD mục 4 — trên web là localStorage.
class AuthProvider extends ChangeNotifier {
  AuthProvider({required this._api, required this._prefs, GoogleAuth? google}) : _google = google {
    _restore();
    // Token hết hạn hoặc tài khoản đã xoá → server trả 401 → về chế độ khách và nhắc đăng nhập lại.
    _api.onUnauthorized = () => unawaited(signOut(expired: true));
    // Web: người dùng bấm nút do Google vẽ, ID token tới qua stream.
    if (google?.support == GoogleAuthSupport.button) {
      _webTokens = google!.webTokens.listen(
        (token) => unawaited(signInWithIdToken(token).catchError((Object _) {})),
        onError: (Object error) {
          _error = error is GoogleAuthException ? error.message : 'Đăng nhập Google không thành công. Vui lòng thử lại.';
          notifyListeners();
        },
      );
    }
  }

  static const tokenKey = 'smartfit.access_token';
  static const userKey = 'smartfit.user.v1';

  final ApiClient _api;
  final SharedPreferences _prefs;
  final GoogleAuth? _google;
  StreamSubscription<String>? _webTokens;

  AuthUser? _user;
  HealthStatus? _server;
  bool _busy = false;
  String? _error;
  bool _sessionExpired = false;

  AuthUser? get user => _user;
  bool get isSignedIn => _user != null;
  bool get busy => _busy;
  String? get error => _error;
  bool get sessionExpired => _sessionExpired;
  // Chưa đọc được /health (mất mạng) → vẫn hiện link; máy chủ tắt thì báo lỗi khi gửi.
  bool get passwordResetAvailable => _server?.passwordReset != 'disabled';
  GoogleAuthSupport get googleSupport => _google?.support ?? GoogleAuthSupport.unsupported;
  GoogleAuth? get google => _google;
  // Nút Google chỉ hiện khi bản build có Client ID và máy chủ xác minh token Google thật.
  bool get googleLoginAvailable =>
      _server?.googleLogin == 'enabled' &&
      (googleSupport == GoogleAuthSupport.interactive || googleSupport == GoogleAuthSupport.button);

  // Đọc /health để biết máy chủ bật những cách đăng nhập nào — gọi khi mở bảng đăng nhập, không gọi lúc khởi động
  // (app mở được khi không có mạng, N04). Đã đọc được rồi thì thôi; lỗi mạng → giữ mặc định.
  Future<void> loadServerFeatures() async {
    if (_server != null) return;
    try {
      _server = await _api.health();
      notifyListeners();
    } catch (_) {}
  }

  void clearError() {
    if (_error == null) return;
    _error = null;
    notifyListeners();
  }

  void dismissSessionExpired() {
    if (!_sessionExpired) return;
    _sessionExpired = false;
    notifyListeners();
  }

  // Đổi ID token (Google, hoặc "mock:<email>" khi máy chủ phát triển chạy AUTH_MODE=mock) lấy JWT của SmartFit.
  Future<void> signInWithIdToken(String idToken) async {
    await _runAuth(() => _api.loginWithGoogle(idToken));
  }

  // Android/macOS: mở hộp chọn tài khoản Google. Người dùng huỷ → false, không báo lỗi.
  Future<bool> signInWithGoogle() async {
    final google = _google;
    if (google == null || googleSupport != GoogleAuthSupport.interactive) return false;
    _error = null;
    String? token;
    try {
      token = await google.signIn();
    } on GoogleAuthException catch (error) {
      _error = error.message;
      notifyListeners();
      return false;
    }
    if (token == null) return false;
    try {
      await signInWithIdToken(token);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<bool> register({
    required String email,
    required String name,
    required String password,
  }) async {
    final trimmedEmail = email.trim();
    final trimmedName = name.trim();
    if (trimmedName.isEmpty) {
      _error = 'Vui lòng nhập họ tên.';
      notifyListeners();
      return false;
    }
    if (trimmedEmail.isEmpty ||
        !trimmedEmail.contains('@') ||
        !trimmedEmail.contains('.')) {
      _error = 'Vui lòng nhập email hợp lệ.';
      notifyListeners();
      return false;
    }
    if (password.length < 6) {
      _error = 'Mật khẩu tối thiểu 6 ký tự.';
      notifyListeners();
      return false;
    }
    try {
      await _runAuth(
        () => _api.register(
          email: trimmedEmail,
          name: trimmedName,
          password: password,
        ),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<bool> loginWithPassword({
    required String email,
    required String password,
  }) async {
    final trimmedEmail = email.trim();
    if (trimmedEmail.isEmpty ||
        !trimmedEmail.contains('@') ||
        !trimmedEmail.contains('.')) {
      _error = 'Vui lòng nhập email hợp lệ.';
      notifyListeners();
      return false;
    }
    if (password.isEmpty) {
      _error = 'Vui lòng nhập mật khẩu.';
      notifyListeners();
      return false;
    }
    try {
      await _runAuth(
        () => _api.login(email: trimmedEmail, password: password),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<bool> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    if (currentPassword.isEmpty) {
      _error = 'Vui lòng nhập mật khẩu hiện tại.';
      notifyListeners();
      return false;
    }
    if (newPassword.length < 6) {
      _error = 'Mật khẩu mới tối thiểu 6 ký tự.';
      notifyListeners();
      return false;
    }
    _busy = true;
    _error = null;
    notifyListeners();
    try {
      // Máy chủ đã đăng xuất mọi phiên cũ (kể cả token đang dùng) → lưu token mới để máy này vẫn đăng nhập.
      await _saveSession(
        await _api.changePassword(
          currentPassword: currentPassword,
          newPassword: newPassword,
        ),
      );
      return true;
    } catch (error) {
      _error = error is ApiException
          ? error.message
          : 'Không thể đổi mật khẩu. Vui lòng thử lại.';
      return false;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  // Gửi mã OTP quên mật khẩu. Trả số giây phải chờ trước khi gửi lại; null khi lỗi (`error` đã đặt).
  Future<int?> requestPasswordReset(String email) async {
    final trimmedEmail = email.trim();
    if (trimmedEmail.isEmpty || !trimmedEmail.contains('@') || !trimmedEmail.contains('.')) {
      _error = 'Vui lòng nhập email hợp lệ.';
      notifyListeners();
      return null;
    }
    _busy = true;
    _error = null;
    notifyListeners();
    try {
      return await _api.forgotPassword(trimmedEmail);
    } catch (error) {
      _error = error is ApiException ? error.message : 'Không thể gửi mã lúc này. Vui lòng thử lại.';
      return null;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  // Đặt mật khẩu mới bằng mã OTP; thành công thì đăng nhập luôn.
  Future<bool> resetPassword({required String email, required String code, required String newPassword}) async {
    if (!RegExp(r'^\d{6}$').hasMatch(code.trim())) {
      _error = 'Mã xác nhận gồm 6 chữ số.';
      notifyListeners();
      return false;
    }
    if (newPassword.length < 6) {
      _error = 'Mật khẩu mới tối thiểu 6 ký tự.';
      notifyListeners();
      return false;
    }
    try {
      await _runAuth(
        () => _api.resetPassword(email: email.trim(), code: code.trim(), newPassword: newPassword),
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<List<PlanSummary>> fetchHistory() => _api.history();

  Future<MealPlan> fetchHistoryPlan(String id) => _api.historyPlan(id);

  Future<Profile?> fetchProfile() async {
    if (!isSignedIn) return null;
    try {
      return await _api.getProfile();
    } catch (_) {
      return null;
    }
  }

  Future<void> updateProfile(Profile profile) async {
    if (!isSignedIn) return;
    try {
      await _api.updateProfile(profile);
    } catch (_) {}
  }

  Future<void> _saveSession(AuthResult result) async {
    _api.accessToken = result.accessToken;
    _user = result.user;
    _sessionExpired = false;
    await _prefs.setString(tokenKey, result.accessToken);
    await _prefs.setString(userKey, jsonEncode(result.user.toJson()));
  }

  Future<void> _runAuth(Future<AuthResult> Function() action) async {
    _busy = true;
    _error = null;
    notifyListeners();
    try {
      await _saveSession(await action());
    } catch (error) {
      _error = error is ApiException
          ? error.message
          : 'Không thể kết nối máy chủ. Hãy kiểm tra backend localhost đang chạy.';
      rethrow;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }

  Future<void> signOut({bool expired = false}) async {
    _api.accessToken = null;
    _user = null;
    _error = null;
    _sessionExpired = expired;
    notifyListeners();
    await _prefs.remove(tokenKey);
    await _prefs.remove(userKey);
    await _google?.signOut();
  }

  @override
  void dispose() {
    unawaited(_webTokens?.cancel());
    super.dispose();
  }

  // Xoá tài khoản và toàn bộ lịch sử trên server (FR-6). Plan đang mở trên máy giữ nguyên, dùng tiếp như khách.
  Future<void> deleteAccount() async {
    _busy = true;
    _error = null;
    notifyListeners();
    try {
      await _api.deleteAccount();
      _busy = false;
      await signOut();
    } catch (error) {
      _error = error is ApiException
          ? error.message
          : 'Không thể xoá tài khoản lúc này. Vui lòng thử lại.';
      _busy = false;
      notifyListeners();
      rethrow;
    }
  }

  void _restore() {
    try {
      final token = _prefs.getString(tokenKey);
      final userText = _prefs.getString(userKey);
      if (token != null && userText != null) {
        try {
          _user = AuthUser.fromJson(readMap(jsonDecode(userText), userKey));
          _api.accessToken = token;
          return;
        } on FormatException {
          // bản lưu hỏng → xoá bên dưới
        }
      }
      unawaited(_prefs.remove(tokenKey));
      unawaited(_prefs.remove(userKey));
    } on TypeError {
      // Ignore incompatible local auth data without blocking offline plans.
    }
  }
}
