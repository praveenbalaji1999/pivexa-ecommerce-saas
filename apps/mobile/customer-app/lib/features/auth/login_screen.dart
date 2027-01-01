import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/state/app_providers.dart';
import '../../shared/theme/pivexa_theme.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailCtrl = TextEditingController();
  final _passCtrl = TextEditingController();
  bool _loading = false;
  String? _error;

  Future<void> _submit() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(storefrontRepositoryProvider).login(
            email: _emailCtrl.text.trim(),
            password: _passCtrl.text,
          );
      final tokens = res['tokens'] as Map<String, dynamic>?;
      if (tokens != null) {
        await ref.read(tokenStorageProvider).saveTokens(
              accessToken: tokens['accessToken'] as String,
              refreshToken: tokens['refreshToken'] as String,
            );
      }
      if (mounted) context.go('/home');
    } catch (_) {
      setState(() => _error = 'Sign in failed. Verify credentials and store domain.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sign In')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'WELCOME BACK',
                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: PivexaTheme.accent, letterSpacing: 1.5),
              ),
              const SizedBox(height: 6),
              const Text(
                'Sign in to your account',
                style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: PivexaTheme.ink),
              ),
              const SizedBox(height: 6),
              const Text(
                'Access your saved wishlist, fast checkout addresses, and live order tracking.',
                style: TextStyle(fontSize: 14, color: PivexaTheme.muted, height: 1.45),
              ),
              const SizedBox(height: 26),
              TextField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Email Address', prefixIcon: Icon(Icons.mail_outline)),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _passCtrl,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Password', prefixIcon: Icon(Icons.lock_outline)),
              ),
              if (_error != null) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFFECACA)),
                  ),
                  child: Text(_error!, style: const TextStyle(color: Color(0xFF991B1B), fontSize: 13)),
                ),
              ],
              const SizedBox(height: 22),
              FilledButton(
                onPressed: _loading ? null : _submit,
                child: Text(_loading ? 'Signing in...' : 'Sign In →'),
              ),
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: () => context.go('/register'),
                child: const Text('New shopper? Create Account'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
