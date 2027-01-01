import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/app_config.dart';
import '../../core/state/app_providers.dart';
import '../../shared/theme/pivexa_theme.dart';
import '../../shared/widgets/async_state_view.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  final PageController _bannerCtrl = PageController();
  Timer? _slideTimer;
  int _activeSlide = 0;
  int _lastSlideCount = 0;
  int _lastIntervalSec = 5;

  @override
  void dispose() {
    _slideTimer?.cancel();
    _bannerCtrl.dispose();
    super.dispose();
  }

  void _syncAutoSlide(int count, int intervalSec) {
    if (count <= 1) {
      _slideTimer?.cancel();
      _slideTimer = null;
      _lastSlideCount = count;
      return;
    }
    final safeInterval = intervalSec.clamp(3, 15);
    if (_lastSlideCount == count && _lastIntervalSec == safeInterval && _slideTimer != null) {
      return;
    }
    _lastSlideCount = count;
    _lastIntervalSec = safeInterval;
    _slideTimer?.cancel();
    _slideTimer = Timer.periodic(Duration(seconds: safeInterval), (_) {
      if (!mounted || !_bannerCtrl.hasClients) return;
      final next = (_activeSlide + 1) % count;
      _bannerCtrl.animateToPage(
        next,
        duration: const Duration(milliseconds: 420),
        curve: Curves.easeOutCubic,
      );
    });
  }

  int _discountPct(dynamic selling, dynamic discount) {
    final s = double.tryParse(selling?.toString() ?? '') ?? 0;
    final d = double.tryParse(discount?.toString() ?? '') ?? 0;
    if (s <= 0 || d <= 0 || d >= s) return 0;
    return (((s - d) / s) * 100).round();
  }

  String? _primaryImage(Map<String, dynamic> p) => AppConfig.resolveProductImage(p);

  List<String> _extractBannerSlides(Map<String, dynamic>? store) {
    final cfg = store?['bannerConfigJson'] as Map<String, dynamic>?;
    final out = <String>[];
    if (cfg != null) {
      final rawSlides = cfg['imageSlides'];
      if (rawSlides is List) {
        for (final s in rawSlides) {
          final resolved = AppConfig.resolveMediaUrl(s?.toString());
          if (resolved != null && !out.contains(resolved)) out.add(resolved);
        }
      }
      final singleImg = AppConfig.resolveMediaUrl(cfg['imageUrl']?.toString());
      if (singleImg != null && !out.contains(singleImg)) out.add(singleImg);
      final poster = AppConfig.resolveMediaUrl(cfg['videoPosterUrl']?.toString());
      if (out.isEmpty && poster != null) out.add(poster);
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final storeAsync = ref.watch(storeSettingsProvider);
    final categoriesAsync = ref.watch(categoriesProvider);
    final productsAsync = ref.watch(productsProvider(null));

    final store = storeAsync.valueOrNull;
    final storeName = store?['storeName'] as String? ?? AppConfig.appName;
    final tagline = store?['tagline'] as String? ?? 'Explore our latest verified collection.';
    final currency = store?['currency'] as String? ?? 'INR';
    final symbol = currency == 'INR' ? '₹' : '$currency ';

    final bannerCfg = store?['bannerConfigJson'] as Map<String, dynamic>?;
    final slides = _extractBannerSlides(store);
    final slideInterval = (bannerCfg?['slideIntervalSec'] as num?)?.toInt() ?? 5;
    final autoSlideEnabled = (bannerCfg?['autoSlide'] as bool?) ?? true;
    if (autoSlideEnabled) {
      _syncAutoSlide(slides.length, slideInterval);
    } else {
      _syncAutoSlide(0, slideInterval);
    }

    final heroBadge = (bannerCfg?['badge'] as String?)?.trim().isNotEmpty == true
        ? bannerCfg!['badge'] as String
        : 'NEW ARRIVALS · LIVE STORE';
    final heroHeadline = (bannerCfg?['headline'] as String?)?.trim().isNotEmpty == true
        ? bannerCfg!['headline'] as String
        : storeName;
    final heroSubtitle = (bannerCfg?['subtitle'] as String?)?.trim().isNotEmpty == true
        ? bannerCfg!['subtitle'] as String
        : tagline;
    final heroCta = (bannerCfg?['ctaText'] as String?)?.trim().isNotEmpty == true
        ? bannerCfg!['ctaText'] as String
        : 'Explore Collection →';

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(storeName),
            Text(
              heroBadge.toUpperCase(),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w700,
                color: PivexaTheme.accent,
                letterSpacing: 0.5,
              ),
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
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(storeSettingsProvider);
          ref.invalidate(categoriesProvider);
          ref.invalidate(productsProvider(null));
        },
        child: CustomScrollView(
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
                        child: Row(
                          children: [
                            const Icon(Icons.search, size: 20, color: PivexaTheme.muted),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                'Search products in $storeName...',
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: PivexaTheme.muted, fontSize: 14),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(22),
                      child: SizedBox(
                        height: 215,
                        width: double.infinity,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            if (slides.isNotEmpty)
                              PageView.builder(
                                controller: _bannerCtrl,
                                itemCount: slides.length,
                                onPageChanged: (idx) => setState(() => _activeSlide = idx),
                                itemBuilder: (_, idx) => Image.network(
                                  slides[idx],
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) => Container(
                                    decoration: const BoxDecoration(
                                      gradient: LinearGradient(
                                        colors: [Color(0xFF0F172A), Color(0xFF1E293B), Color(0xFF92400E)],
                                        begin: Alignment.topLeft,
                                        end: Alignment.bottomRight,
                                      ),
                                    ),
                                  ),
                                ),
                              )
                            else
                              Container(
                                decoration: const BoxDecoration(
                                  gradient: LinearGradient(
                                    colors: [Color(0xFF0F172A), Color(0xFF1E293B), Color(0xFF92400E)],
                                    begin: Alignment.topLeft,
                                    end: Alignment.bottomRight,
                                  ),
                                ),
                              ),
                            Container(
                              decoration: const BoxDecoration(
                                gradient: LinearGradient(
                                  colors: [Color(0xCC0F172A), Color(0x660F172A), Color(0x220F172A)],
                                  begin: Alignment.centerLeft,
                                  end: Alignment.centerRight,
                                ),
                              ),
                            ),
                            Padding(
                              padding: const EdgeInsets.all(20),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                                    decoration: BoxDecoration(
                                      color: const Color(0x33F59E0B),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      heroBadge.toUpperCase(),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: Color(0xFFFDE68A),
                                        fontSize: 10,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: 0.9,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    heroHeadline,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 22,
                                      height: 1.15,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    heroSubtitle,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: Color(0xFFE2E8F0),
                                      fontSize: 12.5,
                                      height: 1.35,
                                    ),
                                  ),
                                  const SizedBox(height: 14),
                                  ElevatedButton(
                                    onPressed: () => context.push('/products'),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: Colors.white,
                                      foregroundColor: PivexaTheme.ink,
                                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
                                    ),
                                    child: Text(heroCta, style: const TextStyle(fontWeight: FontWeight.w800)),
                                  ),
                                ],
                              ),
                            ),
                            if (slides.length > 1)
                              Positioned(
                                bottom: 10,
                                right: 14,
                                child: Row(
                                  children: List.generate(
                                    slides.length,
                                    (idx) => Container(
                                      width: idx == _activeSlide ? 18 : 6,
                                      height: 6,
                                      margin: const EdgeInsets.only(left: 4),
                                      decoration: BoxDecoration(
                                        color: idx == _activeSlide ? Colors.white : Colors.white54,
                                        borderRadius: BorderRadius.circular(999),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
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
                            label: const Text('All Products'),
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
                      'LIVE STOCK SYNC',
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
                        final category = (p['category'] as Map<String, dynamic>?)?['name']?.toString() ?? 'Store';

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
                                          ? Image.network(
                                              imgUrl,
                                              fit: BoxFit.cover,
                                              errorBuilder: (_, __, ___) => const Center(
                                                child: Icon(Icons.inventory_2_outlined, size: 40, color: Color(0xFF94A3B8)),
                                              ),
                                            )
                                          : Container(
                                              decoration: const BoxDecoration(
                                                gradient: LinearGradient(
                                                  colors: [Color(0xFFF5F3EF), Color(0xFFE7E5E4)],
                                                  begin: Alignment.topCenter,
                                                  end: Alignment.bottomCenter,
                                                ),
                                              ),
                                              child: const Icon(Icons.inventory_2_outlined, size: 42, color: Color(0xFF94A3B8)),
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
