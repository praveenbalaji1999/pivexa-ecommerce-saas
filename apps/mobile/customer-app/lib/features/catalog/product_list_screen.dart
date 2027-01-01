import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/app_config.dart';
import '../../core/state/app_providers.dart';
import '../../shared/theme/pivexa_theme.dart';
import '../../shared/widgets/async_state_view.dart';

class ProductListScreen extends ConsumerStatefulWidget {
  const ProductListScreen({super.key});

  @override
  ConsumerState<ProductListScreen> createState() => _ProductListScreenState();
}

class _ProductListScreenState extends ConsumerState<ProductListScreen> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final productsAsync = ref.watch(productsProvider(_search.isEmpty ? null : _search));

    return Scaffold(
      appBar: AppBar(
        title: const Text('Explore Catalog'),
        actions: [
          IconButton(icon: const Icon(Icons.shopping_bag_outlined), onPressed: () => context.push('/cart')),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: TextField(
              decoration: const InputDecoration(
                hintText: 'Search shirts, kurtas, leather bags...',
                prefixIcon: Icon(Icons.search),
              ),
              textInputAction: TextInputAction.search,
              onSubmitted: (val) => setState(() => _search = val.trim()),
            ),
          ),
          Expanded(
            child: productsAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (_, __) => ErrorStateView(
                message: 'Failed to load products.',
                onRetry: () => ref.invalidate(productsProvider(_search.isEmpty ? null : _search)),
              ),
              data: (items) {
                if (items.isEmpty) {
                  return const EmptyStateView(message: 'No matching products found.');
                }
                return ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, idx) {
                    final p = items[idx] as Map<String, dynamic>;
                    final price = p['discountPrice'] ?? p['sellingPrice'] ?? 0;
                    final selling = p['sellingPrice'];
                    final hasDiscount = p['discountPrice'] != null && selling != null && p['discountPrice'] != selling;
                    final availStock = (p['availableStock'] as num?)?.toInt() ?? 1;
                    final isOutOfStock = (p['isOutOfStock'] as bool?) ?? (availStock <= 0);

                    return InkWell(
                      onTap: () => context.push('/product/${p['slug']}'),
                      borderRadius: BorderRadius.circular(16),
                      child: Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: PivexaTheme.border),
                        ),
                        child: Row(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: Container(
                                width: 68,
                                height: 82,
                                color: const Color(0xFFF5F3EF),
                                child: AppConfig.resolveProductImage(p) != null
                                    ? Image.network(
                                        AppConfig.resolveProductImage(p)!,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, __, ___) => const Icon(
                                          Icons.checkroom_outlined,
                                          color: Color(0xFF94A3B8),
                                          size: 30,
                                        ),
                                      )
                                    : const Icon(Icons.checkroom_outlined, color: Color(0xFF94A3B8), size: 30),
                              ),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    ((p['category'] as Map<String, dynamic>?)?['name'] ?? 'Collection').toString().toUpperCase(),
                                    style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: PivexaTheme.accent, letterSpacing: 0.8),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    p['name']?.toString() ?? '',
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: PivexaTheme.ink),
                                  ),
                                  const SizedBox(height: 6),
                                  Row(
                                    children: [
                                      Text('₹$price', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                                      if (hasDiscount) ...[
                                        const SizedBox(width: 8),
                                        Text(
                                          '₹$selling',
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            color: Color(0xFF94A3B8),
                                            decoration: TextDecoration.lineThrough,
                                          ),
                                        ),
                                      ],
                                      const Spacer(),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                        decoration: BoxDecoration(
                                          color: isOutOfStock ? const Color(0xFFFEF2F2) : const Color(0xFFECFDF5),
                                          borderRadius: BorderRadius.circular(999),
                                        ),
                                        child: Text(
                                          isOutOfStock ? 'Out of Stock' : '$availStock left',
                                          style: TextStyle(
                                            fontSize: 10.5,
                                            fontWeight: FontWeight.w700,
                                            color: isOutOfStock ? const Color(0xFF991B1B) : const Color(0xFF065F46),
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            const Icon(Icons.chevron_right, color: PivexaTheme.muted),
                          ],
                        ),
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}
