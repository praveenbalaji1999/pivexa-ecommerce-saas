import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/state/app_providers.dart';

class CheckoutScreen extends ConsumerStatefulWidget {
  const CheckoutScreen({super.key});

  @override
  ConsumerState<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends ConsumerState<CheckoutScreen> {
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _line1Ctrl = TextEditingController();
  final _cityCtrl = TextEditingController();
  final _stateCtrl = TextEditingController();
  final _zipCtrl = TextEditingController();
  String _provider = 'COD';
  bool _submitting = false;
  String? _error;

  Future<void> _placeOrder() async {
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await ref.read(storefrontRepositoryProvider).checkout(
        paymentProvider: _provider,
        shippingAddress: {
          'recipientName': _nameCtrl.text.trim(),
          'phone': _phoneCtrl.text.trim(),
          'line1': _line1Ctrl.text.trim(),
          'city': _cityCtrl.text.trim(),
          'state': _stateCtrl.text.trim(),
          'postalCode': _zipCtrl.text.trim(),
          'country': 'India',
        },
      );
      if (mounted) context.go('/orders');
    } catch (_) {
      setState(() => _error = 'Checkout failed. Verify address, stock, and payment method.');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Checkout')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Recipient Name')),
            TextField(controller: _phoneCtrl, decoration: const InputDecoration(labelText: 'Phone')),
            TextField(controller: _line1Ctrl, decoration: const InputDecoration(labelText: 'Street Address')),
            TextField(controller: _cityCtrl, decoration: const InputDecoration(labelText: 'City')),
            TextField(controller: _stateCtrl, decoration: const InputDecoration(labelText: 'State')),
            TextField(controller: _zipCtrl, decoration: const InputDecoration(labelText: 'Postal Code')),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: _provider,
              decoration: const InputDecoration(labelText: 'Payment Method'),
              items: const [
                DropdownMenuItem(value: 'COD', child: Text('Cash on Delivery')),
                DropdownMenuItem(value: 'RAZORPAY', child: Text('Razorpay')),
              ],
              onChanged: (v) => setState(() => _provider = v ?? 'COD'),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: Color(0xFF991B1B))),
            ],
            const SizedBox(height: 20),
            FilledButton(
              onPressed: _submitting ? null : _placeOrder,
              child: Text(_submitting ? 'Placing Order...' : 'Place Order'),
            ),
          ],
        ),
      ),
    );
  }
}
