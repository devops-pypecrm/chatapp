import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:baatchit/core/widgets.dart';

void main() {
  testWidgets('Avatar shows emoji and language badge', (t) async {
    await t.pumpWidget(const MaterialApp(home: Scaffold(body: Center(child: Avatar('🙂', badge: 'Hindi')))));
    expect(find.text('🙂'), findsOneWidget);
    expect(find.text('हिन्दी'), findsOneWidget);
  });
}
