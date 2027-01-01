import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/state/app_providers.dart';
import '../../shared/widgets/async_state_view.dart';

class WishlistScreen extends ConsumerWidget {
  const WishlistScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Wishlist')),
      body: FutureBuilder<List<dynamic>>(
        future: ref.read(storefrontRepositoryProvider).listWishlist(),
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          final items = snapshot.data ?? [];
          if (items.isEmpty) {
            return const EmptyStateView(message: 'No wishlist items yet.');
          }
          return ListView.builder(
            itemCount: items.length,
            itemBuilder: (_, idx) {
              final item = items[idx] as Map<String, dynamic>;
              final prod = item['product'] as Map<String, dynamic>?;
              return ListTile(
                title: Text(prod?['name']?.toString() ?? ''),
                onTap: () => context.push('/product/${prod?['slug']}'),
              );
            },
          );
        },
      ),
    );
  }
}
