import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:my_ai_app/providers/auth_provider.dart';
import 'package:my_ai_app/widgets/auth_sheet.dart';
import 'package:my_ai_app/widgets/forgot_password_sheet.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../fake_backend.dart';
import '../fixture_loader.dart';

void main() {
  Future<(FakeBackend, AuthProvider)> pumpLogin(WidgetTester tester, {Map<String, Object>? health}) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final backend = FakeBackend();
    if (health != null) backend.responses['/health'] = health;
    final auth = AuthProvider(api: backend.api, prefs: prefs);
    await auth.loadServerFeatures();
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
    return (backend, auth);
  }

  Future<void> sendCode(WidgetTester tester) async {
    await tester.tap(find.byKey(const Key('auth-forgot-link')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('forgot-email-input')), 'minh@vku.edu.vn');
    await tester.tap(find.byKey(const Key('forgot-send-button')));
    await tester.pumpAndSettle();
  }

  Future<void> fillNewPassword(WidgetTester tester, {String confirm = 'newpass1'}) async {
    await tester.enterText(find.byKey(const Key('forgot-code-input')), '123456');
    await tester.enterText(find.byKey(const Key('forgot-password-input')), 'newpass1');
    await tester.enterText(find.byKey(const Key('forgot-confirm-input')), confirm);
    await tester.ensureVisible(find.byKey(const Key('forgot-reset-button')));
    await tester.tap(find.byKey(const Key('forgot-reset-button')));
    await tester.pumpAndSettle();
  }

  testWidgets('quên mật khẩu: gửi mã, đặt mật khẩu mới rồi đăng nhập luôn', (tester) async {
    final (backend, auth) = await pumpLogin(tester);
    await sendCode(tester);

    expect(backend.paths.last, '/api/v1/auth/password/forgot');
    expect(jsonDecode(backend.requests.last.body), {'email': 'minh@vku.edu.vn'});
    expect(find.byKey(const Key('forgot-code-input')), findsOneWidget);
    expect(find.textContaining('Gửi lại mã (60s)'), findsOneWidget);
    final resend = tester.widget<TextButton>(find.byKey(const Key('forgot-resend-button')));
    expect(resend.onPressed, isNull);

    await fillNewPassword(tester);

    expect(backend.paths.last, '/api/v1/auth/password/reset');
    expect(jsonDecode(backend.requests.last.body), {
      'email': 'minh@vku.edu.vn',
      'code': '123456',
      'new_password': 'newpass1',
    });
    expect(auth.isSignedIn, isTrue);
    expect(find.byKey(const Key('forgot-code-input')), findsNothing);
    expect(find.byKey(const Key('auth-email-input')), findsNothing);
  });

  testWidgets('nút gửi lại bật sau 60 giây đếm ngược', (tester) async {
    final (backend, _) = await pumpLogin(tester);
    await sendCode(tester);
    await tester.pump(const Duration(seconds: 61));
    final resend = tester.widget<TextButton>(find.byKey(const Key('forgot-resend-button')));
    expect(resend.onPressed, isNotNull);
    await tester.tap(find.byKey(const Key('forgot-resend-button')));
    await tester.pumpAndSettle();
    expect(backend.paths.where((p) => p == '/api/v1/auth/password/forgot'), hasLength(2));
  });

  testWidgets('mật khẩu xác nhận khác → báo lỗi, không gửi request', (tester) async {
    final (backend, _) = await pumpLogin(tester);
    await sendCode(tester);
    final before = backend.requests.length;
    await fillNewPassword(tester, confirm: 'khac1234');
    expect(find.text('Mật khẩu xác nhận không khớp.'), findsOneWidget);
    expect(backend.requests.length, before);
  });

  testWidgets('mã sai → hiện thông báo của máy chủ, vẫn ở bước nhập mã', (tester) async {
    final (backend, auth) = await pumpLogin(tester);
    await sendCode(tester);
    backend.failWith = 400;
    await fillNewPassword(tester);
    expect(auth.isSignedIn, isFalse);
    expect(auth.error, isNotNull);
    expect(find.descendant(of: find.byType(ForgotPasswordSheet), matching: find.text(auth.error!)), findsOneWidget);
    expect(find.byKey(const Key('forgot-code-input')), findsOneWidget);
  });

  testWidgets('máy chủ tắt chức năng → không hiện link Quên mật khẩu', (tester) async {
    await pumpLogin(tester, health: {...loadFixture('health'), 'password_reset': 'disabled'});
    expect(find.byKey(const Key('auth-forgot-link')), findsNothing);
  });

  testWidgets('đăng nhập bị giới hạn (429) → hiện đúng câu máy chủ có số phút phải chờ', (tester) async {
    final (backend, auth) = await pumpLogin(tester);
    backend.failWith = 429;
    await tester.enterText(find.byKey(const Key('auth-email-input')), 'minh@vku.edu.vn');
    await tester.enterText(find.byKey(const Key('auth-password-input')), 'secret123');
    await tester.tap(find.byKey(const Key('auth-submit-button')));
    await tester.pumpAndSettle();
    expect(auth.isSignedIn, isFalse);
    expect(find.text(loadFixture('error_429')['message'] as String), findsOneWidget);
  });
}
