import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:pivexa_customer_app/main.dart';

void main() {
  testWidgets('renders PIVEXA splash route on boot', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: PivexaCustomerApp()));
    expect(find.text('PIVEXA'), findsOneWidget);
  });
}
