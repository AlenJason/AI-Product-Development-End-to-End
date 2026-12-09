import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:my_ai_app/providers/auth_provider.dart';
import 'package:my_ai_app/services/google_auth.dart';
import 'package:my_ai_app/widgets/auth_sheet.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../fake_backend.dart';
import '../fake_google_auth.dart';
import '../fixture_loader.dart';

void main() {
  Future<(FakeBackend, AuthProvider, FakeGoogleAuth)> pumpLogin(
    WidgetTester tester, {
    String googleLogin = 'enabled',
    GoogleAuthSupport support = GoogleAuthSupport.interactive,
  }) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final backend = FakeBackend();
    backend.responses['/health'] = {...loadFixture('health'), 'google_login': googleLogin};
    final google = FakeGoogleAuth(support: support);
    final auth = AuthProvider(api: backend.api, prefs: prefs, google: google);
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: auth,
        child: MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                key: const Key('open-login'),
                onPressed: () => startAuthSignIn(context),
                child: const Text('Mở'),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byKey(const Key('open-login')));
    await tester.pumpAndSettle();
    return (backend, auth, google);
  }

  Future<void> tapGoogle(WidgetTester tester) async {
    await tester.ensureVisible(find.byKey(const Key('google-signin-button')));
    await tester.tap(find.byKey(const Key('google-signin-button')));
    await tester.pumpAndSettle();
  }

  testWidgets('bấm Đăng nhập với Google → gửi ID token, đăng nhập, đóng bảng', (tester) async {
    final (backend, auth, google) = await pumpLogin(tester);
    await tapGoogle(tester);
    expect(google.signInCalls, 1);
    expect(backend.paths.last, '/api/v1/auth/google');
    expect(jsonDecode(backend.requests.last.body), {'id_token': 'google-id-token'});
    expect(auth.isSignedIn, isTrue);
    expect(find.byKey(const Key('auth-email-input')), findsNothing);
  });

  testWidgets('huỷ hộp chọn tài khoản → không lỗi, bảng vẫn mở', (tester) async {
    final (backend, auth, google) = await pumpLogin(tester);
    google.token = null;
    await tapGoogle(tester);
    expect(backend.paths, isNot(contains('/api/v1/auth/google')));
    expect(auth.error, isNull);
    expect(auth.isSignedIn, isFalse);
    expect(find.byKey(const Key('auth-email-input')), findsOneWidget);
  });

  testWidgets('lỗi của Google → hiện câu tiếng Việt', (tester) async {
    final (_, auth, google) = await pumpLogin(tester);
    google.error = const GoogleAuthException('Đăng nhập Google không thành công. Vui lòng thử lại.');
    await tapGoogle(tester);
    expect(auth.isSignedIn, isFalse);
    expect(find.text('Đăng nhập Google không thành công. Vui lòng thử lại.'), findsOneWidget);
  });

  testWidgets('máy chủ chưa bật Google (mock/disabled) → ẩn nút', (tester) async {
    for (final mode in ['mock', 'disabled']) {
      await pumpLogin(tester, googleLogin: mode);
      expect(find.byKey(const Key('google-signin-button')), findsNothing, reason: mode);
    }
  });

  testWidgets('bản build chưa cấu hình Client ID → ẩn nút', (tester) async {
    await pumpLogin(tester, support: GoogleAuthSupport.notConfigured);
    expect(find.byKey(const Key('google-signin-button')), findsNothing);
    expect(find.byKey(const Key('google-web-button')), findsNothing);
  });

  testWidgets('web: nút do Google vẽ, token tới qua stream → đăng nhập', (tester) async {
    final (backend, auth, google) = await pumpLogin(tester, support: GoogleAuthSupport.button);
    expect(find.byKey(const Key('google-web-button')), findsOneWidget);
    google.sendWebToken('web-token');
    await tester.pumpAndSettle();
    expect(jsonDecode(backend.requests.last.body), {'id_token': 'web-token'});
    expect(auth.isSignedIn, isTrue);
    expect(find.byKey(const Key('auth-email-input')), findsNothing);
  });

  testWidgets('đăng nhập khi có route khác nằm trên bảng đăng nhập → không đóng nhầm route đó', (tester) async {
    final (_, auth, _) = await pumpLogin(tester);
    final loginContext = tester.element(find.byKey(const Key('auth-email-input')));
    Navigator.of(loginContext).push(
      MaterialPageRoute<void>(builder: (_) => const Scaffold(body: Text('Màn phía trên', key: Key('top-route')))),
    );
    await tester.pumpAndSettle();
    await auth.signInWithIdToken('google-id-token');
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('top-route')), findsOneWidget);
    // Đóng route phía trên → bảng đăng nhập (đã đăng nhập xong) tự đóng nốt.
    Navigator.of(tester.element(find.byKey(const Key('top-route')))).pop();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('auth-email-input')), findsNothing);
  });

  testWidgets('đăng xuất cũng thoát phiên Google', (tester) async {
    final (_, auth, google) = await pumpLogin(tester);
    await tapGoogle(tester);
    await auth.signOut();
    expect(google.signOutCalls, 1);
  });
}
