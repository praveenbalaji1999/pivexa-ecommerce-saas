import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/state/app_providers.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Profile')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: ref.read(storefrontRepositoryProvider).getProfile(),
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          final profile = snapshot.data;
          if (profile == null || profile.isEmpty) {
            return Center(
              child: FilledButton(
                onPressed: () => context.go('/login'),
                child: const Text('Sign In to View Profile'),
              ),
            );
          }
          return Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(profile['fullName']?.toString() ?? '', style: Theme.of(context).textTheme.titleLarge),
                Text(profile['email']?.toString() ?? ''),
                const SizedBox(height: 20),
                OutlinedButton(
                  onPressed: () async {
                    await ref.read(tokenStorageProvider).clear();
                    if (context.mounted) context.go('/login');
                  },
                  child: const Text('Sign Out'),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
