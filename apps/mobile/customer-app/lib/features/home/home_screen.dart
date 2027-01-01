import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/state/app_providers.dart';
import '../../shared/theme/pivexa_theme.dart';
import '../../shared/widgets/async_state_view.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  int _discountPct(dynamic selling, dynamic discount) {
    final s = double.tryParse(selling?.toString() ?? '') ?? 0;
    final d = double.tryParse(discount?.toString() ?? '') ?? 0;
    if (s <= 0 || d <= 0 || d >= s) return 0;
    return (((s - d) / s) * 100).round();
  }

  String? _primaryImage(Map<String, dynamic> p) {
    final imgs = p['images'] as List<dynamic>?;
    if (imgs != null && imgs.isNotEmpty) {
      final first = imgs.first as Map<String, dynamic>?;
      final url = first?['url']?.toString();
      if (url != null && url.startsWith('http')) return url;
    }
    return null;
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final storeAsync = ref.watch(storeSettingsProvider);
    final categoriesAsync = ref.watch(categoriesProvider);
    final productsAsync = ref.watch(productsProvider(null));

    final storeName = storeAsync.valueOrNull?['storeName'] as String? ?? 'PIVEXA Store';
    final currency = storeAsync.valueOrNull?['currency'] as String? ?? 'INR';
    final symbol = currency == 'INR' ? '₹' : '$currency ';

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(storeName),
            const Text(
              'FREE SHIPPING ABOVE ₹999 · CODE: WELCOME10',
              style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: PivexaTheme.accent, letterSpacing: 0.5),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.favorite_border),
            onPressed: () => context.go('/wishlist'),
          ),
          IconButton(
            icon: const Icon(Icons.shopping_bag_outlined),
            onPressed: () => context.push('/cart'),
          ),
        ],
      ),
      body: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  InkWell(
                    onTap: () => context.push('/products'),
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: PivexaTheme.border),
                      ),
                      child: const Row(
                        children: [
                          Icon(Icons.search, size: 20, color: PivexaTheme.muted),
                          SizedBox(width: 10),
                          Text(
                            'Search kurtas, linen shirts, bags...',
                            style: TextStyle(color: PivexaTheme.muted, fontSize: 14),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(22),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(22),
                      gradient: const LinearGradient(
                        colors: [Color(0xFF0F172A), Color(0xFF1E293B), Color(0xFF92400E)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0x33F59E0B),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Text(
                            'FLAT 10% OFF · WELCOME10',
                            style: TextStyle(
                              color: Color(0xFFFDE68A),
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 1.0,
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Artisan Crafted\nNew Arrivals',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 24,
                            height: 1.15,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Handloom silhouettes & timeless accessories shipped straight from our studio.',
                          style: TextStyle(color: Color(0xFFCBD5E1), fontSize: 12.5, height: 1.45),
                        ),
                        const SizedBox(height: 16),
                        ElevatedButton(
                          onPressed: () => context.push('/products'),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.white,
                            foregroundColor: PivexaTheme.ink,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
                          ),
                          child: const Text('Explore Collection →', style: TextStyle(fontWeight: FontWeight.w800)),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          categoriesAsync.when(
            loading: () => const SliverToBoxAdapter(child: SizedBox.shrink()),
            error: (_, __) => const SliverToBoxAdapter(child: SizedBox.shrink()),
            data: (cats) {
              if (cats.isEmpty) return const SliverToBoxAdapter(child: SizedBox.shrink());
              return SliverToBoxAdapter(
                child: SizedBox(
                  height: 44,
                  child: ListView.separated(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    scrollDirection: Axis.horizontal,
                    itemCount: cats.length + 1,
                    separatorBuilder: (_, __) => const SizedBox(width: 8),
                    itemBuilder: (_, idx) {
                      if (idx == 0) {
                        return ChoiceChip(
                          label: const Text('All Styles'),
                          selected: true,
                          onSelected: (_) => context.push('/products'),
                        );
                      }
                      final cat = cats[idx - 1] as Map<String, dynamic>;
                      return ActionChip(
                        label: Text(cat['name']?.toString() ?? ''),
                        backgroundColor: Colors.white,
                        side: const BorderSide(color: PivexaTheme.border),
                        onPressed: () => context.push('/products'),
                      );
                    },
                  ),
                ),
              );
            },
          ),
          const SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.fromLTRB(16, 18, 16, 10),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Trending Now',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: PivexaTheme.ink),
                  ),
                  Text(
                    'CURATED PICKS',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: PivexaTheme.accent, letterSpacing: 1.0),
                  ),
                ],
              ),
            ),
          ),
          productsAsync.when(
            loading: () => const SliverFillRemaining(child: Center(child: CircularProgressIndicator())),
            error: (_, __) => SliverFillRemaining(
              child: ErrorStateView(
                message: 'Unable to reach store backend. Verify API_BASE_URL and STORE_DOMAIN.',
                onRetry: () => ref.invalidate(productsProvider(null)),
              ),
            ),
            data: (products) {
              if (products.isEmpty) {
                return const SliverFillRemaining(
                  child: EmptyStateView(message: 'No products published on this store yet.'),
                );
              }
              return SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                sliver: SliverGrid(
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 2,
                    childAspectRatio: 0.64,
                    crossAxisSpacing: 12,
                    mainAxisSpacing: 14,
                  ),
                  delegate: SliverChildBuilderDelegate(
                    (context, index) {
                      final p = products[index] as Map<String, dynamic>;
                      final selling = p['sellingPrice'];
                      final discount = p['discountPrice'];
                      final displayPrice = discount ?? selling ?? 0;
                      final pct = _discountPct(selling, discount);
                      final availStock = (p['availableStock'] as num?)?.toInt() ?? 1;
                      final isOutOfStock = (p['isOutOfStock'] as bool?) ?? (availStock <= 0);
                      final imgUrl = _primaryImage(p);
                      final category = (p['category'] as Map<String, dynamic>?)?['name']?.toString() ?? 'Boutique';

                      return GestureDetector(
                        onTap: () => context.push('/product/${p['slug']}'),
                        child: Container(
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(color: PivexaTheme.border),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                flex: 6,
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    imgUrl != null
                                        ? Image.network(imgUrl, fit: BoxFit.cover)
                                        : Container(
                                            decoration: const BoxDecoration(
                                              gradient: LinearGradient(
                                                colors: [Color(0xFFF5F3EF), Color(0xFFE7E5E4)],
                                                begin: Alignment.topCenter,
                                                end: Alignment.bottomCenter,
                                              ),
                                            ),
                                            child: const Icon(Icons.checkroom_outlined, size: 42, color: Color(0xFF94A3B8)),
                                          ),
                                    if (isOutOfStock)
                                      Positioned(
                                        top: 10,
                                        left: 10,
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                          decoration: BoxDecoration(
                                            color: PivexaTheme.ink,
                                            borderRadius: BorderRadius.circular(999),
                                          ),
                                          child: const Text(
                                            'OUT OF STOCK',
                                            style: TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.w800),
                                          ),
                                        ),
                                      )
                                    else if (pct > 0)
                                      Positioned(
                                        top: 10,
                                        left: 10,
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                          decoration: BoxDecoration(
                                            color: PivexaTheme.discountRed,
                                            borderRadius: BorderRadius.circular(999),
                                          ),
                                          child: Text(
                                            '-$pct%',
                                            style: const TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.w800),
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                              Expanded(
                                flex: 4,
                                child: Padding(
                                  padding: const EdgeInsets.all(11),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        category.toUpperCase(),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: PivexaTheme.muted, letterSpacing: 0.6),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        p['name']?.toString() ?? '',
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: PivexaTheme.ink, height: 1.25),
                                      ),
                                      const Spacer(),
                                      Row(
                                        children: [
                                          Text(
                                            '$symbol$displayPrice',
                                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: PivexaTheme.ink),
                                          ),
                                          if (pct > 0) ...[
                                            const SizedBox(width: 6),
                                            Text(
                                              '$symbol$selling',
                                              style: const TextStyle(
                                                fontSize: 11.5,
                                                color: Color(0xFF94A3B8),
                                                decoration: TextDecoration.lineThrough,
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                    childCount: products.length,
                  ),
                ),
              );
            },
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: 0,
        onDestinationSelected: (idx) {
          const routes = ['/home', '/products', '/orders', '/wishlist', '/profile'];
          context.go(routes[idx]);
        },
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.grid_view_outlined), selectedIcon: Icon(Icons.grid_view), label: 'Shop'),
          NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'Orders'),
          NavigationDestination(icon: Icon(Icons.favorite_outline), selectedIcon: Icon(Icons.favorite), label: 'Wishlist'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
