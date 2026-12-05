import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});
  @override
  ConsumerState<HomeScreen> createState() => _HomeState();
}

class _HomeState extends ConsumerState<HomeScreen> {
  bool shown = false;
  Timer? tick;
  @override
  void initState() {
    super.initState();
    tick = Timer.periodic(const Duration(seconds: 1), (_) => mounted ? setState(() {}) : null);
  }

  @override
  void dispose() {
    tick?.cancel();
    super.dispose();
  }

  Future<void> claim() async {
    try {
      await Api.i.post('/daily/claim');
      ref.invalidate(dailyProvider);
      ref.invalidate(meProvider);
      if (mounted) toast(context, 'Coins added');
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
  }

  void popup(int amount) {
    showModalBottomSheet<void>(
      context: context,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (c) => Container(
        decoration: const BoxDecoration(borderRadius: BorderRadius.vertical(top: Radius.circular(28)), gradient: LinearGradient(colors: [Color(0xFFFFD9B0), Colors.white], begin: Alignment.topCenter, end: Alignment.center)),
        padding: const EdgeInsets.fromLTRB(24, 28, 24, 28),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('DAILY FREE COINS', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, letterSpacing: 1.5, color: Color(0xFF5A3420))),
          const SizedBox(height: 20),
          const CoinDot(size: 120),
          const SizedBox(height: 20),
          Text('$amount coins', style: const TextStyle(fontSize: 44, fontWeight: FontWeight.w900, color: Color(0xFFC9A04A))),
          const Text('Your free coins for today are ready.', style: TextStyle(color: Color(0xFF7A5A3A))),
          const SizedBox(height: 20),
          FilledButton(
            onPressed: () {
              Navigator.pop(c);
              claim();
            },
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF5A3420), minimumSize: const Size.fromHeight(54), shape: const StadiumBorder()),
            child: const Text('CLAIM NOW', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
          ),
        ]),
      ),
    );
  }

  String countdown(int nextAt) {
    final d = Duration(milliseconds: (nextAt - DateTime.now().millisecondsSinceEpoch).clamp(0, 1 << 40));
    String p(int n) => n.toString().padLeft(2, '0');
    return '${p(d.inHours)}h ${p(d.inMinutes % 60)}m ${p(d.inSeconds % 60)}s';
  }

  @override
  Widget build(BuildContext context) {
    final online = ref.watch(onlineProvider).value ?? [];
    final daily = ref.watch(dailyProvider).value;
    if (daily != null && daily['canClaim'] == true && !shown) {
      shown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? popup(daily['amount'] as int) : null);
    }
    final rooms = [
      ('Connect Rooms', kPink, '📞', '/connect'),
      ('Making Rooms', kPurple, '🍹', '/making'),
      ('Radio', const Color(0xFFFF8A2B), '📻', '/live'),
      ('Celeb Connect', const Color(0xFFFFBF1F), '⭐', '/celeb'),
      ('Dumb Charades', const Color(0xFF16A05A), '🎭', '/live'),
    ];
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(onlineProvider);
        ref.invalidate(dailyProvider);
      },
      child: ListView(children: [
        TabHeader(trailing: IconButton(onPressed: () => context.push('/gifts'), icon: const Icon(Icons.emoji_events, color: Color(0xFFF59A1B), size: 30))),
        if (daily != null)
          Container(
            margin: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), gradient: const LinearGradient(colors: [Color(0xFFFFE3C4), Color(0xFFFFD2A0)])),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('✨ DAILY FREE COINS', style: TextStyle(fontWeight: FontWeight.w700, letterSpacing: 1.2, color: Color(0xFF5A3420))),
              const SizedBox(height: 10),
              Row(children: [
                const CoinDot(size: 56),
                const SizedBox(width: 16),
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${daily['amount']} coins', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: Color(0xFF5A3420))),
                  Text(daily['canClaim'] == true ? 'ready to claim' : 'claimed', style: const TextStyle(color: Color(0xFF16A05A), fontWeight: FontWeight.w700)),
                ]),
              ]),
              const SizedBox(height: 12),
              daily['canClaim'] == true
                  ? FilledButton(onPressed: claim, style: FilledButton.styleFrom(backgroundColor: const Color(0xFF5A3420), minimumSize: const Size.fromHeight(44), shape: const StadiumBorder()), child: const Text('Claim now'))
                  : Container(width: double.infinity, padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: Colors.white54, borderRadius: BorderRadius.circular(99)), child: Text('Next reward in ${countdown(daily['nextAt'] as int)}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w600))),
            ]),
          ),
        SectionTitle('Baatchit Connect', action: FilledButton.tonalIcon(onPressed: () => context.go('/connect'), icon: const Icon(Icons.shuffle, size: 18), label: const Text('Random'))),
        SizedBox(height: 190, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 14), children: [for (final u in online.take(3)) PersonCard(user: u, chat: false, onTap: () => _open(context, u))])),
        const SectionTitle('Baatchit Chat', chip: 'New'),
        SizedBox(height: 190, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 14), children: [for (final u in online.skip(3).take(3)) PersonCard(user: u, chat: true, onTap: () => _open(context, u))])),
        const SectionTitle('All Room Types'),
        SizedBox(
          height: 180,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 14), children: [
            for (final r in rooms)
              GestureDetector(
                onTap: () => context.go(r.$4),
                child: Container(
                  width: 160,
                  margin: const EdgeInsets.only(right: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(color: r.$2, borderRadius: BorderRadius.circular(22)),
                  child: Stack(children: [
                    Text(r.$1, style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900, height: 1.1)),
                    Positioned(right: 0, bottom: 0, child: Text(r.$3, style: const TextStyle(fontSize: 56))),
                  ]),
                ),
              ),
          ]),
        ),
        const SizedBox(height: 24),
      ]),
    );
  }

  void _open(BuildContext c, Json u) {
    if (u['demo'] == true) {
      toast(c, 'Demo persona. Real users appear when they are online.');
    } else {
      c.push('/user/${u['id']}');
    }
  }
}
