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
  bool _loading = true;
  bool _busy = false;
  String? _selectedVariantId;
  String? _status;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final p = await ref.read(storefrontRepositoryProvider).getProductBySlug(widget.slug);
      final variants = (p['variants'] as List<dynamic>?) ?? [];
      setState(() {
        _product = p;
        if (variants.isNotEmpty) {
          _selectedVariantId = (variants.first as Map<String, dynamic>)['id']?.toString();
        }
        _loading = false;
      });
    } catch (_) {
      setState(() => _loading = false);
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
    final variants = (p?['variants'] as List<dynamic>?) ?? [];
    final price = p?['discountPrice'] ?? p?['sellingPrice'] ?? 0;
    final selling = p?['sellingPrice'];
    final hasDiscount = p?['discountPrice'] != null && selling != null && p?['discountPrice'] != selling;
    int availStock = (p?['availableStock'] as num?)?.toInt() ?? 0;
    if (_selectedVariantId != null && variants.isNotEmpty) {
      final sel = variants.cast<Map<String, dynamic>>().where((v) => v['id']?.toString() == _selectedVariantId);
      if (sel.isNotEmpty && sel.first['availableStock'] != null) {
        availStock = (sel.first['availableStock'] as num).toInt();
      }
    }
    final isOutOfStock = availStock <= 0;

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
                setState(() => _status = 'Saved to your wishlist.');
              } catch (_) {
                if (mounted) context.push('/login');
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
                          child: AppConfig.resolveProductImage(p) != null
                              ? Image.network(
                                  AppConfig.resolveProductImage(p)!,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, __, ___) => const Center(
                                    child: Icon(Icons.checkroom_outlined, size: 78, color: Color(0xFF94A3B8)),
                                  ),
                                )
                              : const Center(
                                  child: Icon(Icons.checkroom_outlined, size: 78, color: Color(0xFF94A3B8)),
                                ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      Text(
                        ((p['category'] as Map<String, dynamic>?)?['name'] ?? 'BOUTIQUE COLLECTION').toString().toUpperCase(),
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
                          Text('₹$price', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: PivexaTheme.ink)),
                          if (hasDiscount) ...[
                            const SizedBox(width: 10),
                            Text(
                              '₹$selling',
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
                        const Text('SELECT SIZE / VARIANT', style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, letterSpacing: 1.0, color: PivexaTheme.muted)),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: variants.map((raw) {
                            final v = raw as Map<String, dynamic>;
                            final vid = v['id']?.toString();
                            final label = v['size']?.toString() ?? v['sku']?.toString() ?? 'Standard';
                            final selected = vid == _selectedVariantId;
                            return ChoiceChip(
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
                              p['description']?.toString() ?? 'Crafted with premium materials for lasting comfort.',
                              style: const TextStyle(fontSize: 14, height: 1.55, color: Color(0xFF334155)),
                            ),
                            const Divider(height: 24),
                            const Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('✓ Authentic Quality', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF047857))),
                                Text('✓ 7-Day Easy Exchange', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Color(0xFF047857))),
                              ],
                            ),
                          ],
                        ),
                      ),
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
                        Text('₹$price', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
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
