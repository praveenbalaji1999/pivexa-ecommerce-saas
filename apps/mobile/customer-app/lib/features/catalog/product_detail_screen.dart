import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config/app_config.dart';
import '../../core/state/app_providers.dart';
import '../../shared/theme/pivexa_theme.dart';

class ProductDetailScreen extends ConsumerStatefulWidget {
  const ProductDetailScreen({super.key, required this.slug});

  final String slug;

  @override
  ConsumerState<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends ConsumerState<ProductDetailScreen> {
  Map<String, dynamic>? _product;
  List<dynamic> _reviews = const [];
  bool _loading = true;
  bool _busy = false;
  String? _selectedVariantId;
  int _activeImg = 0;
  String? _status;

  static const Map<String, Color> _namedColours = {
    'black': Color(0xFF111827),
    'white': Color(0xFFF8FAFC),
    'ivory': Color(0xFFF5F5DC),
    'red': Color(0xFFDC2626),
    'crimson': Color(0xFFB91C1C),
    'maroon': Color(0xFF7F1D1D),
    'blue': Color(0xFF2563EB),
    'navy': Color(0xFF1E3A8A),
    'indigo': Color(0xFF4338CA),
    'green': Color(0xFF16A34A),
    'emerald': Color(0xFF059669),
    'yellow': Color(0xFFEAB308),
    'gold': Color(0xFFD97706),
    'pink': Color(0xFFEC4899),
    'purple': Color(0xFF9333EA),
    'grey': Color(0xFF6B7280),
    'gray': Color(0xFF6B7280),
    'brown': Color(0xFF78350F),
    'orange': Color(0xFFEA580C),
  };

  Color _swatchColor(String? name) {
    if (name == null) return PivexaTheme.muted;
    final key = name.trim().toLowerCase();
    return _namedColours[key] ?? PivexaTheme.accent;
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final repo = ref.read(storefrontRepositoryProvider);
      final p = await repo.getProductBySlug(widget.slug);
      final variants = (p['variants'] as List<dynamic>?) ?? [];
      List<dynamic> reviews = const [];
      final pid = p['id']?.toString();
      if (pid != null) {
        try {
          final revRes = await repo.listProductReviews(pid);
          reviews = (revRes['items'] as List<dynamic>?) ??
              (revRes['reviews'] as List<dynamic>?) ??
              const [];
        } catch (_) {}
      }
      if (!mounted) return;
      setState(() {
        _product = p;
        _reviews = reviews;
        if (variants.isNotEmpty) {
          _selectedVariantId = (variants.first as Map<String, dynamic>)['id']?.toString();
        }
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _addToCart() async {
    final id = _product?['id'] as String?;
    if (id == null) return;
    setState(() => _busy = true);
    try {
      await ref.read(storefrontRepositoryProvider).addToCart(
            productId: id,
            variantId: _selectedVariantId,
            quantity: 1,
          );
      setState(() => _status = 'Added to your shopping bag.');
    } catch (_) {
      if (mounted) context.push('/login');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = _product;
    final store = ref.watch(storeSettingsProvider).valueOrNull;
    final currency = store?['currency'] as String? ?? 'INR';
    final symbol = currency == 'INR' ? '₹' : '$currency ';

    final variants = (p?['variants'] as List<dynamic>?) ?? [];
    Map<String, dynamic>? selectedVariant;
    if (_selectedVariantId != null && variants.isNotEmpty) {
      for (final raw in variants) {
        final v = raw as Map<String, dynamic>;
        if (v['id']?.toString() == _selectedVariantId) {
          selectedVariant = v;
          break;
        }
      }
    }

    final selling = selectedVariant?['sellingPrice'] ?? p?['sellingPrice'];
    final discount = selectedVariant?['discountPrice'] ?? p?['discountPrice'];
    final price = discount ?? selling ?? 0;
    final hasDiscount = discount != null && selling != null && discount != selling;

    int availStock = (p?['availableStock'] as num?)?.toInt() ?? 0;
    if (selectedVariant != null && selectedVariant['availableStock'] != null) {
      availStock = (selectedVariant['availableStock'] as num).toInt();
    }
    final isOutOfStock = availStock <= 0;
    final images = AppConfig.resolveAllProductImages(p);

    return Scaffold(
      appBar: AppBar(
        title: Text(p?['name']?.toString() ?? 'Product Details'),
        actions: [
          IconButton(
            icon: const Icon(Icons.favorite_border),
            onPressed: () async {
              final id = p?['id'] as String?;
              if (id == null) return;
              try {
                await ref.read(storefrontRepositoryProvider).addWishlist(id);
                if (mounted) setState(() => _status = 'Saved to your wishlist.');
              } catch (_) {
                if (context.mounted) context.push('/login');
              }
            },
          ),
          IconButton(
            icon: const Icon(Icons.shopping_bag_outlined),
            onPressed: () => context.push('/cart'),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : p == null
              ? const Center(child: Text('Product not found.'))
              : SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(18, 10, 18, 110),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(24),
                        child: Container(
                          height: 310,
                          width: double.infinity,
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [Color(0xFFF5F3EF), Color(0xFFE7E5E4)],
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                            ),
                            border: Border.all(color: PivexaTheme.border),
                          ),
                          child: images.isNotEmpty
                              ? Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    PageView.builder(
                                      itemCount: images.length,
                                      onPageChanged: (i) => setState(() => _activeImg = i),
                                      itemBuilder: (_, i) => Image.network(
                                        images[i],
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, __, ___) => const Center(
                                          child: Icon(Icons.inventory_2_outlined, size: 78, color: Color(0xFF94A3B8)),
                                        ),
                                      ),
                                    ),
                                    if (images.length > 1)
                                      Positioned(
                                        bottom: 12,
                                        left: 0,
                                        right: 0,
                                        child: Row(
                                          mainAxisAlignment: MainAxisAlignment.center,
                                          children: List.generate(
                                            images.length,
                                            (i) => Container(
                                              width: i == _activeImg ? 18 : 7,
                                              height: 7,
                                              margin: const EdgeInsets.symmetric(horizontal: 3),
                                              decoration: BoxDecoration(
                                                color: i == _activeImg ? Colors.white : Colors.white60,
                                                borderRadius: BorderRadius.circular(999),
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                  ],
                                )
                              : const Center(
                                  child: Icon(Icons.inventory_2_outlined, size: 78, color: Color(0xFF94A3B8)),
                                ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      Text(
                        ((p['category'] as Map<String, dynamic>?)?['name'] ?? 'COLLECTION').toString().toUpperCase(),
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: PivexaTheme.accent, letterSpacing: 1.2),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        p['name']?.toString() ?? '',
                        style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: PivexaTheme.ink, height: 1.2),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.baseline,
                        textBaseline: TextBaseline.alphabetic,
                        children: [
                          Text('$symbol$price', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: PivexaTheme.ink)),
                          if (hasDiscount) ...[
                            const SizedBox(width: 10),
                            Text(
                              '$symbol$selling',
                              style: const TextStyle(fontSize: 16, color: Color(0xFF94A3B8), decoration: TextDecoration.lineThrough),
                            ),
                          ],
                          const SizedBox(width: 10),
                          const Text('Inclusive of taxes', style: TextStyle(fontSize: 12, color: PivexaTheme.muted)),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: isOutOfStock
                              ? const Color(0xFFFEF2F2)
                              : (availStock <= 5 ? const Color(0xFFFFFBEB) : const Color(0xFFECFDF5)),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          isOutOfStock
                              ? 'Currently Out of Stock'
                              : (availStock <= 5 ? 'Hurry! Only $availStock left in stock' : 'In Stock ($availStock available)'),
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: isOutOfStock
                                ? const Color(0xFF991B1B)
                                : (availStock <= 5 ? const Color(0xFF92400E) : const Color(0xFF065F46)),
                          ),
                        ),
                      ),
                      if (variants.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        const Text(
                          'SELECT COLOUR / SIZE VARIANT',
                          style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, letterSpacing: 1.0, color: PivexaTheme.muted),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: variants.map((raw) {
                            final v = raw as Map<String, dynamic>;
                            final vid = v['id']?.toString();
                            final colour = v['colour']?.toString();
                            final size = v['size']?.toString();
                            final parts = [
                              if (colour != null && colour.isNotEmpty) colour,
                              if (size != null && size.isNotEmpty) size,
                            ];
                            final label = parts.isNotEmpty ? parts.join(' · ') : (v['sku']?.toString() ?? 'Standard');
                            final selected = vid == _selectedVariantId;
                            return ChoiceChip(
                              avatar: (colour != null && colour.isNotEmpty)
                                  ? Container(
                                      width: 14,
                                      height: 14,
                                      decoration: BoxDecoration(
                                        color: _swatchColor(colour),
                                        shape: BoxShape.circle,
                                        border: Border.all(color: Colors.black26),
                                      ),
                                    )
                                  : null,
                              label: Text(label),
                              selected: selected,
                              selectedColor: PivexaTheme.ink,
                              labelStyle: TextStyle(
                                color: selected ? Colors.white : PivexaTheme.ink,
                                fontWeight: FontWeight.w700,
                              ),
                              onSelected: (_) => setState(() => _selectedVariantId = vid),
                            );
                          }).toList(),
                        ),
                      ],
                      const SizedBox(height: 20),
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: PivexaTheme.border),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('Product Details', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
                            const SizedBox(height: 8),
                            Text(
                              p['description']?.toString() ?? 'Crafted with premium materials for lasting quality.',
                              style: const TextStyle(fontSize: 14, height: 1.55, color: Color(0xFF334155)),
                            ),
                            const Divider(height: 24),
                            const Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('✓ Verified Store Quality', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF047857))),
                                Text('✓ Real-Time Live Stock', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF047857))),
                              ],
                            ),
                          ],
                        ),
                      ),
                      if (_reviews.isNotEmpty) ...[
                        const SizedBox(height: 18),
                        Text(
                          'Customer Reviews (${_reviews.length})',
                          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 8),
                        ..._reviews.take(5).map((raw) {
                          final r = raw as Map<String, dynamic>;
                          final rating = (r['rating'] as num?)?.toInt() ?? 5;
                          return Container(
                            width: double.infinity,
                            margin: const EdgeInsets.only(bottom: 8),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: PivexaTheme.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(
                                      (r['customer'] as Map<String, dynamic>?)?['fullName']?.toString() ?? 'Verified Buyer',
                                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                                    ),
                                    Text('★' * rating, style: const TextStyle(color: Color(0xFFD97706), fontSize: 13)),
                                  ],
                                ),
                                if (r['comment'] != null && r['comment'].toString().isNotEmpty) ...[
                                  const SizedBox(height: 4),
                                  Text(r['comment'].toString(), style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
                                ],
                              ],
                            ),
                          );
                        }),
                      ],
                      if (_status != null) ...[
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFECFDF5),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFA7F3D0)),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.check_circle, color: Color(0xFF059669), size: 18),
                              const SizedBox(width: 8),
                              Expanded(child: Text(_status!, style: const TextStyle(color: Color(0xFF065F46), fontWeight: FontWeight.w600))),
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
      bottomNavigationBar: p == null
          ? null
          : SafeArea(
              child: Container(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: PivexaTheme.border)),
                ),
                child: Row(
                  children: [
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('TOTAL', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: PivexaTheme.muted)),
                        Text('$symbol$price', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      ],
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: FilledButton(
                        onPressed: (_busy || isOutOfStock) ? null : _addToCart,
                        child: Text(isOutOfStock ? 'Out of Stock' : (_busy ? 'Adding...' : 'Add to Shopping Bag')),
                      ),
                    ),
                  ],
                ),
              ),
            ),
    );
  }
}
