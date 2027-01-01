import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/app_config.dart';
import '../../core/state/app_providers.dart';
import '../../shared/theme/pivexa_theme.dart';
import '../../shared/widgets/async_state_view.dart';

class CartScreen extends ConsumerStatefulWidget {
  const CartScreen({super.key});

  @override
  ConsumerState<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends ConsumerState<CartScreen> {
  Map<String, dynamic>? _cart;
  bool _loading = true;
  final _couponCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final cart = await ref.read(storefrontRepositoryProvider).getCart();
      setState(() {
        _cart = cart;
        _loading = false;
      });
    } catch (_) {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = (_cart?['items'] as List<dynamic>?) ?? [];
    return Scaffold(
      appBar: AppBar(title: Text('Shopping Bag (${items.length})')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : items.isEmpty
              ? EmptyStateView(
                  message: 'Your shopping bag is empty. Sign in or browse our curated collection.',
                  actionLabel: 'Explore Store',
                  onAction: () => context.go('/products'),
                )
              : Column(
                  children: [
                    Expanded(
                      child: ListView.separated(
                        padding: const EdgeInsets.all(16),
                        itemCount: items.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 10),
                        itemBuilder: (_, idx) {
                          final item = items[idx] as Map<String, dynamic>;
                          final prod = item['product'] as Map<String, dynamic>?;
                          final variant = item['variant'] as Map<String, dynamic>?;
                          final variantText = [
                            if (variant?['colour'] != null && variant!['colour'].toString().isNotEmpty) variant['colour'].toString(),
                            if (variant?['size'] != null && variant!['size'].toString().isNotEmpty) 'Size ${variant['size']}',
                          ].join(' · ');
                          final imgUrl = AppConfig.resolveProductImage(prod);
                          return Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(color: PivexaTheme.border),
                            ),
                            child: Row(
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(10),
                                  child: Container(
                                    width: 56,
                                    height: 68,
                                    color: const Color(0xFFF5F3EF),
                                    child: imgUrl != null
                                        ? Image.network(
                                            imgUrl,
                                            fit: BoxFit.cover,
                                            errorBuilder: (_, __, ___) => const Icon(Icons.inventory_2_outlined, color: Color(0xFF94A3B8)),
                                          )
                                        : const Icon(Icons.inventory_2_outlined, color: Color(0xFF94A3B8)),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        prod?['name']?.toString() ?? '',
                                        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14.5),
                                      ),
                                      if (variantText.isNotEmpty) ...[
                                        const SizedBox(height: 2),
                                        Text(variantText, style: const TextStyle(color: PivexaTheme.accent, fontSize: 12, fontWeight: FontWeight.w600)),
                                      ],
                                      const SizedBox(height: 4),
                                      Text('Qty: ${item['quantity']}', style: const TextStyle(color: PivexaTheme.muted, fontSize: 12.5)),
                                    ],
                                  ),
                                ),
                                Text(
                                  '₹${item['unitPriceSnapshot']}',
                                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 22),
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        border: Border(top: BorderSide(color: PivexaTheme.border)),
                        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _couponCtrl,
                                  decoration: const InputDecoration(hintText: 'Promo code (e.g. WELCOME10)'),
                                ),
                              ),
                              const SizedBox(width: 10),
                              SizedBox(
                                width: 96,
                                child: OutlinedButton(
                                  onPressed: () async {
                                    if (_couponCtrl.text.trim().isEmpty) return;
                                    final updated = await ref.read(storefrontRepositoryProvider).applyCoupon(_couponCtrl.text.trim());
                                    setState(() => _cart = updated);
                                  },
                                  child: const Text('Apply'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text('Order Total', style: TextStyle(fontSize: 15, color: PivexaTheme.muted, fontWeight: FontWeight.w600)),
                              Text('₹${_cart?['totalAmount'] ?? 0}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                            ],
                          ),
                          const SizedBox(height: 14),
                          FilledButton(
                            onPressed: () => context.push('/checkout'),
                            child: const Text('Proceed to Secure Checkout →'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
    );
  }
}
