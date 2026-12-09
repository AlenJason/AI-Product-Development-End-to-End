import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme/app_colors.dart';
import '../core/theme/app_text_styles.dart';
import '../providers/auth_provider.dart';
import '../services/google_auth.dart';

/// Nút "Đăng nhập với Google" + đường kẻ "hoặc". Ẩn hẳn khi bản build chưa có Client ID
/// hoặc máy chủ chưa bật Google (`/health` → `google_login != "enabled"`).
class GoogleSignInSection extends StatelessWidget {
  const GoogleSignInSection({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    if (!auth.googleLoginAvailable) return const SizedBox.shrink();
    final button = auth.googleSupport == GoogleAuthSupport.button
        // Web: Google bắt buộc dùng nút của Google Identity Services; token tới qua AuthProvider.
        ? Center(child: auth.google!.button())
        : OutlinedButton.icon(
            key: const Key('google-signin-button'),
            onPressed: auth.busy ? null : () => auth.signInWithGoogle(),
            icon: const Icon(Icons.g_mobiledata, size: 28),
            label: const Text('Đăng nhập với Google'),
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
          );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        button,
        const SizedBox(height: 14),
        Row(
          children: [
            const Expanded(child: Divider(color: AppColors.border)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Text('hoặc', style: AppTextStyles.bodySmall),
            ),
            const Expanded(child: Divider(color: AppColors.border)),
          ],
        ),
        const SizedBox(height: 14),
      ],
    );
  }
}
