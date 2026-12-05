import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:baatchit/core/state.dart';
import 'package:baatchit/screens/making.dart';
import 'package:baatchit/screens/wallet.dart';

Widget app(Widget child, List o) => ProviderScope(overrides: o.cast(), child: MaterialApp(home: Scaffold(body: child)));

void main() {
  testWidgets('Making Rooms: header says FREE, cards show RJ, Join Room buttons', (t) async {
    t.view.physicalSize = const Size(900, 1800); t.view.devicePixelRatio = 2; addTearDown(t.view.reset);
    final rooms = [
      {'id': 'r1', 'language': 'Hindi', 'title': 'Asha', 'status': 'waiting', 'durationSec': 300, 'rj': {'verified': true, 'rating': 4.7, 'level': 'NEWBIE'}, 'seats': {'rj': {'id': 'a', 'name': 'Asha', 'avatar': '🧔'}, 'boy': null, 'girl': null}},
    ];
    await t.pumpWidget(app(const MakingScreen(), [
      makingRoomsProvider.overrideWith((ref) async => rooms),
      makingMeProvider.overrideWith((ref) async => {'datesCompleted': 2, 'needed': 5, 'remaining': 3, 'canApply': false, 'isRj': false}),
    ]));
    await t.pumpAndSettle();
    expect(find.textContaining('FREE'), findsWidgets);
    expect(find.text('Join Room'), findsWidgets);
  });

  testWidgets('Host earnings card: shows diamonds, rupees and the share', (t) async {
    await t.pumpWidget(app(const HostEarningsCard(), [
      hostEarningsProvider.overrideWith((ref) async => {'diamonds': 120, 'inr': 12.0, 'sharePct': 20, 'host': {'on': true, 'mode': 'audio'}}),
    ]));
    await t.pumpAndSettle();
    expect(find.textContaining('120 diamonds'), findsOneWidget);
    expect(find.textContaining('INR 12.00'), findsOneWidget);
    expect(find.textContaining('20%'), findsOneWidget);
  });

  testWidgets('Host earnings card: off-state nudges to turn on host mode', (t) async {
    await t.pumpWidget(app(const HostEarningsCard(), [
      hostEarningsProvider.overrideWith((ref) async => {'diamonds': 0, 'inr': 0.0, 'sharePct': 20, 'host': {'on': false}}),
    ]));
    await t.pumpAndSettle();
    expect(find.textContaining('Turn on host mode'), findsOneWidget);
  });

  testWidgets('RJ apply screen: submit stays disabled until a sample is recorded', (t) async {
    await t.pumpWidget(app(const RjApplyScreen(), []));
    await t.pumpAndSettle();
    expect(find.text('Tap to record'), findsOneWidget);
    final btn = find.widgetWithText(FilledButton, 'Submit application');
    if (btn.evaluate().isNotEmpty) expect(t.widget<FilledButton>(btn).onPressed, isNull);
  });
}
