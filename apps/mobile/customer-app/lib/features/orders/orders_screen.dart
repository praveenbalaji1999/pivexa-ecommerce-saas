import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/state/app_providers.dart';
import '../../shared/widgets/async_state_view.dart';

class OrdersScreen extends ConsumerWidget {
  const OrdersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('Order History & Tracking')),
      body: FutureBuilder<List<dynamic>>(
        future: ref.read(storefrontRepositoryProvider).listMyOrders(),
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          final orders = snapshot.data ?? [];
          if (orders.isEmpty) {
            return const EmptyStateView(message: 'No orders found.');
          }
          return ListView.separated(
            itemCount: orders.length,
            separatorBuilder: (_, __) => const Divider(height: 1),
            itemBuilder: (_, idx) {
              final o = orders[idx] as Map<String, dynamic>;
              return ListTile(
                title: Text(o['orderNumber']?.toString() ?? ''),
                subtitle: Text('Status: ${o['orderStatus']} · Payment: ${o['paymentStatus']}'),
                trailing: Text('${o['currency']} ${o['totalAmount']}'),
              );
            },
          );
        },
      ),
    );
  }
}
