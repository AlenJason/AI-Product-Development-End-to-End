import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme/app_colors.dart';
import '../core/theme/app_text_styles.dart';
import '../providers/auth_provider.dart';
import 'ui_kit.dart';

/// Quên mật khẩu (BRD FR-6): bước 1 nhập email nhận mã OTP, bước 2 nhập mã + mật khẩu mới.
/// Trả về `true` khi đã đặt lại mật khẩu và đăng nhập.
Future<bool> showForgotPasswordSheet(BuildContext context, {String initialEmail = ''}) async {
  final auth = context.read<AuthProvider?>();
  if (auth == null) return false;
  auth.clearError();
  final done = await showModalBottomSheet<bool>(
    context: context,
    useSafeArea: true,
    isScrollControlled: true,
    constraints: const BoxConstraints(maxWidth: 430),
    backgroundColor: Colors.transparent,
    builder: (_) => ForgotPasswordSheet(initialEmail: initialEmail),
  );
  return done == true;
}

class ForgotPasswordSheet extends StatefulWidget {
  const ForgotPasswordSheet({super.key, this.initialEmail = ''});

  final String initialEmail;

  @override
  State<ForgotPasswordSheet> createState() => _ForgotPasswordSheetState();
}

class _ForgotPasswordSheetState extends State<ForgotPasswordSheet> {
  late final _email = TextEditingController(text: widget.initialEmail.trim());
  final _code = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _codeSent = false;
  bool _obscure = true;
  int _resendIn = 0;
  Timer? _timer;
  String? _localError;

  @override
  void dispose() {
    _timer?.cancel();
    _email.dispose();
    _code.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  void _startCountdown(int seconds) {
    _timer?.cancel();
    setState(() => _resendIn = seconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return timer.cancel();
      setState(() => _resendIn = _resendIn > 0 ? _resendIn - 1 : 0);
      if (_resendIn == 0) timer.cancel();
    });
  }

  Future<void> _sendCode() async {
    setState(() => _localError = null);
    final wait = await context.read<AuthProvider>().requestPasswordReset(_email.text);
    if (!mounted || wait == null) return;
    setState(() => _codeSent = true);
    _startCountdown(wait);
  }

  Future<void> _reset() async {
    final auth = context.read<AuthProvider>();
    auth.clearError();
    setState(() => _localError = null);
    if (_password.text != _confirm.text) {
      setState(() => _localError = 'Mật khẩu xác nhận không khớp.');
      return;
    }
    final ok = await auth.resetPassword(email: _email.text, code: _code.text, newPassword: _password.text);
    if (!mounted) return;
    if (ok) Navigator.pop(context, true);
  }

  void _clearErrors() {
    context.read<AuthProvider>().clearError();
    if (_localError != null) setState(() => _localError = null);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final errorMessage = _localError ?? auth.error;
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(22, 18, 22, 20 + bottomInset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(2)),
              ),
            ),
            const SizedBox(height: 16),
            Text('Quên mật khẩu', style: AppTextStyles.h2),
            const SizedBox(height: 4),
            Text(
              _codeSent
                  ? 'Nhập mã 6 số vừa gửi tới ${_email.text.trim()} (hiệu lực 10 phút) và mật khẩu mới.'
                  : 'Nhập email đã đăng ký, chúng tôi sẽ gửi mã xác nhận để đặt lại mật khẩu.',
              style: AppTextStyles.bodySmall,
            ),
            const SizedBox(height: 14),
            TextField(
              key: const Key('forgot-email-input'),
              controller: _email,
              enabled: !auth.busy && !_codeSent,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.done,
              onChanged: (_) => _clearErrors(),
              onSubmitted: (_) => auth.busy || _codeSent ? null : _sendCode(),
              decoration: const InputDecoration(
                labelText: 'Email',
                hintText: 'minh@vku.edu.vn',
                prefixIcon: Icon(Icons.alternate_email),
              ),
            ),
            if (_codeSent) ...[
              const SizedBox(height: 12),
              TextField(
                key: const Key('forgot-code-input'),
                controller: _code,
                enabled: !auth.busy,
                keyboardType: TextInputType.number,
                maxLength: 6,
                textInputAction: TextInputAction.next,
                onChanged: (_) => _clearErrors(),
                decoration: const InputDecoration(
                  labelText: 'Mã xác nhận',
                  hintText: '6 chữ số',
                  counterText: '',
                  prefixIcon: Icon(Icons.pin_outlined),
                ),
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  key: const Key('forgot-resend-button'),
                  onPressed: auth.busy || _resendIn > 0 ? null : _sendCode,
                  child: Text(_resendIn > 0 ? 'Gửi lại mã (${_resendIn}s)' : 'Gửi lại mã'),
                ),
              ),
              TextField(
                key: const Key('forgot-password-input'),
                controller: _password,
                enabled: !auth.busy,
                obscureText: _obscure,
                textInputAction: TextInputAction.next,
                onChanged: (_) => _clearErrors(),
                decoration: InputDecoration(
                  labelText: 'Mật khẩu mới',
                  hintText: 'Tối thiểu 6 ký tự',
                  prefixIcon: const Icon(Icons.lock_outline),
                  suffixIcon: IconButton(
                    onPressed: () => setState(() => _obscure = !_obscure),
                    icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                key: const Key('forgot-confirm-input'),
                controller: _confirm,
                enabled: !auth.busy,
                obscureText: _obscure,
                textInputAction: TextInputAction.done,
                onChanged: (_) => _clearErrors(),
                onSubmitted: (_) => auth.busy ? null : _reset(),
                decoration: const InputDecoration(
                  labelText: 'Xác nhận mật khẩu mới',
                  hintText: 'Nhập lại mật khẩu mới',
                  prefixIcon: Icon(Icons.lock_reset_outlined),
                ),
              ),
            ],
            if (errorMessage != null) ...[
              const SizedBox(height: 12),
              NoticePanel(message: errorMessage, error: true),
            ],
            const SizedBox(height: 16),
            if (_codeSent)
              GradientButton(
                key: const Key('forgot-reset-button'),
                label: auth.busy ? 'Đang đặt lại…' : 'Đặt lại mật khẩu',
                icon: Icons.lock_reset,
                onPressed: auth.busy ? null : _reset,
              )
            else
              GradientButton(
                key: const Key('forgot-send-button'),
                label: auth.busy ? 'Đang gửi mã…' : 'Gửi mã xác nhận',
                icon: Icons.mark_email_read_outlined,
                onPressed: auth.busy ? null : _sendCode,
              ),
            const SizedBox(height: 6),
            TextButton(
              onPressed: auth.busy ? null : () => Navigator.pop(context, false),
              child: const Text('Quay lại đăng nhập'),
            ),
          ],
        ),
      ),
    );
  }
}
