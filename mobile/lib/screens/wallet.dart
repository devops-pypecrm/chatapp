import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

class CoinStoreScreen extends ConsumerWidget {
  const CoinStoreScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cfg = ref.watch(configProvider).value;
    final packs = ((cfg?['coinPacks'] ?? []) as List).cast<Map>();
    Future<void> buy(Map p) async {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text('Buy ${p['coins']} coins?'),
          content: Text('₹${p['inr']}\n\nDemo mode: no real payment is taken. Real payments plug in here (Razorpay or store billing).'),
          actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Add coins (demo)'))],
        ),
      );
      if (ok != true) return;
      try {
        await Api.i.post('/purchases/mock', {'packId': p['id']});
        ref.invalidate(meProvider);
        if (context.mounted) toast(context, 'Coins added (demo)');
      } on ApiError catch (e) {
        if (context.mounted) toast(context, e.message);
      }
    }

    return Scaffold(
      backgroundColor: const Color(0xFFEDEDF2),
      appBar: AppBar(
        title: const Text('Baatchit Coins', style: TextStyle(fontWeight: FontWeight.w800)),
        actions: [
          FilledButton.icon(onPressed: () => context.go('/home'), icon: const CoinDot(size: 20), label: const Text('Win coins'), style: FilledButton.styleFrom(backgroundColor: kPurple, shape: const StadiumBorder())),
          const SizedBox(width: 8),
          const CoinPill(),
          const SizedBox(width: 8),
        ],
      ),
      body: ListView(children: [
        Container(
          color: Colors.white,
          padding: const EdgeInsets.all(16),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(22),
            child: Column(children: [
              Container(
                color: const Color(0xFFD71F45),
                padding: const EdgeInsets.all(14),
                child: Row(children: [
                  const Expanded(child: Column(children: [
                    Chip(label: Text('Coupon - POWER40', style: TextStyle(fontWeight: FontWeight.w800))),
                    Text('440 → ₹119', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700)),
                    Text('1200 → ₹299', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700)),
                    Text('2500 → ₹599', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700)),
                    Text('Sample coupon (demo)', style: TextStyle(color: Colors.white70, fontSize: 12)),
                  ])),
                  FilledButton(onPressed: () => toast(context, 'Coupons are a stub: pack prices already show the discount'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFFFB400), foregroundColor: Colors.white, padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 16)), child: const Text('APPLY', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17))),
                ]),
              ),
              Container(color: const Color(0xFF0B2A1F), width: double.infinity, padding: const EdgeInsets.all(14), child: const Text('View all coupons  >', textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800))),
            ]),
          ),
        ),
        Container(
          color: const Color(0xFF9B5CFF),
          padding: const EdgeInsets.all(16),
          child: Column(children: [
            const Padding(padding: EdgeInsets.symmetric(vertical: 20), child: Text('Coin Pack', style: TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w800))),
            GridView.count(
              crossAxisCount: 3,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 14,
              crossAxisSpacing: 12,
              childAspectRatio: .72,
              children: [
                for (final p in packs)
                  GestureDetector(
                    onTap: () => buy(p),
                    child: Stack(clipBehavior: Clip.none, children: [
                      Container(
                        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14)),
                        clipBehavior: Clip.antiAlias,
                        child: Column(children: [
                          const Spacer(),
                          const Text('🪙', style: TextStyle(fontSize: 34)),
                          Text('${p['coins']}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                          const Text('Coins', style: TextStyle(color: Colors.black54)),
                          const Spacer(),
                          Container(
                            width: double.infinity,
                            color: const Color(0xFFEAE3FF),
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Column(children: [
                              Text('₹${p['inr']}', style: const TextStyle(color: Color(0xFF4B27C4), fontWeight: FontWeight.w900, fontSize: 18)),
                              if (p['mrp'] != null) Text('₹${p['mrp']}', style: const TextStyle(decoration: TextDecoration.lineThrough, color: Colors.black45)),
                            ]),
                          ),
                        ]),
                      ),
                      if (p['off'] != null) Positioned(left: 6, top: 0, child: Container(padding: const EdgeInsets.fromLTRB(5, 3, 5, 8), decoration: const BoxDecoration(color: Color(0xFF7B1FA2), borderRadius: BorderRadius.vertical(bottom: Radius.circular(6))), child: Text('${p['off']}%\nOFF', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w900, height: 1)))),
                      if (p['popular'] == true) Positioned(left: 8, top: -14, child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: const Color(0xFFFF4D6D), borderRadius: BorderRadius.circular(99)), child: const Text('POPULAR', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800)))),
                    ]),
                  ),
              ],
            ),
          ]),
        ),
        const Padding(padding: EdgeInsets.fromLTRB(16, 22, 16, 10), child: Center(child: Text('Benefits of Baatchit Coins', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)))),
        const Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
          _Benefit(Icons.connected_tv, 'Connect with friends'),
          _Benefit(Icons.card_giftcard, 'Gift your friends'),
          _Benefit(Icons.workspace_premium, 'Add DP frames'),
        ]),
        Padding(
          padding: const EdgeInsets.all(24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Share Baatchit on WhatsApp', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
            const Text('Earn 50 free coins on every successful referral (referral rewards are a stub)'),
            const SizedBox(height: 14),
            FilledButton.icon(
              onPressed: () => SharePlus.instance.share(ShareParams(text: 'Talk to people in your language on Baatchit. Join me!')),
              icon: const Icon(Icons.share),
              label: const Text('Share Baatchit', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              style: FilledButton.styleFrom(backgroundColor: const Color(0xFF4CAF50), minimumSize: const Size.fromHeight(54), shape: const StadiumBorder()),
            ),
          ]),
        ),
        ListTile(leading: const Icon(Icons.help, color: Color(0xFF3B9BFF), size: 36), title: const Text('Help Center', style: TextStyle(color: Color(0xFF3B9BFF), fontWeight: FontWeight.w800, fontSize: 18)), trailing: const Icon(Icons.chevron_right), onTap: () => toast(context, 'Help center is a stub')),
        const SizedBox(height: 20),
      ]),
    );
  }
}

class _Benefit extends StatelessWidget {
  const _Benefit(this.i, this.t);
  final IconData i;
  final String t;
  @override
  Widget build(BuildContext context) => SizedBox(width: 110, child: Column(children: [Icon(i, size: 54, color: const Color(0xFFF59A1B)), const SizedBox(height: 6), Text(t, textAlign: TextAlign.center, style: const TextStyle(color: Colors.black54, fontSize: 16))]));
}

class MyGiftsScreen extends ConsumerWidget {
  const MyGiftsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(meProvider).value ?? {};
    final payouts = ref.watch(payoutsProvider).value ?? [];
    final d = (me['diamonds'] ?? 0) as num;
    Future<void> withdraw() async {
      final upi = TextEditingController();
      final ok = await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: const Text('Withdraw to UPI'), content: TextField(controller: upi, decoration: const InputDecoration(labelText: 'UPI ID')), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Withdraw'))]));
      if (ok != true) return;
      try {
        await Api.i.post('/payouts', {'upi': upi.text.trim()});
        ref.invalidate(meProvider);
        ref.invalidate(payoutsProvider);
        if (context.mounted) toast(context, 'Withdrawal requested');
      } on ApiError catch (e) {
        if (context.mounted) toast(context, e.message);
      }
    }

    Future<void> kyc() async {
      final pan = TextEditingController(), name = TextEditingController();
      final ok = await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: const Text('Submit KYC details'), content: Column(mainAxisSize: MainAxisSize.min, children: [TextField(controller: pan, decoration: const InputDecoration(labelText: 'PAN')), TextField(controller: name, decoration: const InputDecoration(labelText: 'Full name'))]), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('Submit'))]));
      if (ok != true) return;
      try {
        await Api.i.post('/kyc', {'pan': pan.text.trim().toUpperCase(), 'fullName': name.text.trim()});
        if (context.mounted) toast(context, 'KYC saved (demo check: format only)');
      } on ApiError catch (e) {
        if (context.mounted) toast(context, e.message);
      }
    }

    return Scaffold(
      backgroundColor: kMint,
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(14), children: [
          Row(children: [
            GestureDetector(onTap: () => context.pop(), child: Container(padding: const EdgeInsets.fromLTRB(8, 8, 22, 8), decoration: BoxDecoration(color: const Color(0xFF0B2A1F), borderRadius: BorderRadius.circular(99)), child: const Row(mainAxisSize: MainAxisSize.min, children: [CircleAvatar(backgroundColor: Colors.white, radius: 18, child: Icon(Icons.arrow_back, color: kInk)), SizedBox(width: 10), Text('My Gifts', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800))]))),
            const Spacer(),
            PopupMenuButton<String>(onSelected: (v) => v == 'kyc' ? kyc() : context.push('/transactions'), itemBuilder: (_) => const [PopupMenuItem(value: 'kyc', child: Text('Submit KYC Details')), PopupMenuItem(value: 'tx', child: Text('Get Details'))]),
          ]),
          const SizedBox(height: 16),
          const HostEarningsCard(),
          Container(
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(28)),
            clipBehavior: Clip.antiAlias,
            child: Column(children: [
              Padding(
                padding: const EdgeInsets.all(18),
                child: Column(children: [
                  Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Diamonds', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)), Text('💎 $d', style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900, color: kGreen))]),
                    const CircleAvatar(radius: 28, backgroundColor: Color(0xFFFFB400), child: Icon(Icons.swap_horiz, color: kInk)),
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('Money', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)), Text('₹${(d * 0.1).toStringAsFixed(0)}', style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w900, color: kGreen))]),
                  ]),
                  const SizedBox(height: 14),
                  FilledButton(onPressed: withdraw, style: FilledButton.styleFrom(backgroundColor: kGreen, minimumSize: const Size.fromHeight(54), shape: const StadiumBorder()), child: const Text('Withdraw', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
                ]),
              ),
              Container(width: double.infinity, color: const Color(0xFFF8F8F8), padding: const EdgeInsets.all(16), child: const Text('Conversion rate: 💎1 = ₹0.1 · min withdrawal ₹100', textAlign: TextAlign.center, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700))),
            ]),
          ),
          const SizedBox(height: 18),
          Row(children: [
            Expanded(child: _How('How to get\nmore gifts?', () => toast(context, 'Go live on Radio or take calls: listeners send gifts'))),
            const SizedBox(width: 12),
            Expanded(child: _How('How to increase\nconversion rate?', () => toast(context, 'Rates improve with level (stub)'))),
          ]),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: const BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Recent Transactions', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              if (payouts.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 50), child: Center(child: Text('No recent transactions', style: TextStyle(color: Colors.black45, fontSize: 17)))),
              for (final p in payouts) ListTile(title: Text('₹${(p['inr'] as num).toStringAsFixed(2)} to ${p['upi']}'), subtitle: Text('${p['status']}')),
            ]),
          ),
        ]),
      ),
    );
  }
}

class _How extends StatelessWidget {
  const _How(this.t, this.f);
  final String t;
  final VoidCallback f;
  @override
  Widget build(BuildContext context) => GestureDetector(
        onTap: f,
        child: Container(height: 140, padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: const Color(0xFF7AE0B8), borderRadius: BorderRadius.circular(24)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(t, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)), const Spacer(), const Align(alignment: Alignment.bottomRight, child: Icon(Icons.arrow_forward, size: 30))])),
      );
}

class TransactionsScreen extends ConsumerWidget {
  const TransactionsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(walletProvider).value;
    final h = ((w?['history'] ?? []) as List).cast<Map>();
    return Scaffold(
      appBar: AppBar(title: const Text('Transactions')),
      body: h.isEmpty ? const Center(child: Text('Nothing yet')) : ListView(children: [for (final e in h) ListTile(leading: Icon(e['currency'] == 'coins' ? Icons.monetization_on : Icons.diamond, color: const Color(0xFFF59A1B)), title: Text('${e['amount']} ${e['currency']}'), subtitle: Text('${e['reason']}'))]),
    );
  }
}

/// Host earnings: share of what joiners paid in your 1:1 rooms and chats (diamonds, withdrawable below).
class HostEarningsCard extends ConsumerWidget {
  const HostEarningsCard({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final e = ref.watch(hostEarningsProvider).value;
    if (e == null) return const SizedBox.shrink();
    final host = Map<String, dynamic>.from((e['host'] ?? {}) as Map);
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(24), gradient: const LinearGradient(colors: [Color(0xFF16A05A), Color(0xFF0E7A57)])),
      child: Row(children: [
        const Text('🎙️', style: TextStyle(fontSize: 34)),
        const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Host earnings', style: TextStyle(color: Colors.white70, fontWeight: FontWeight.w700)),
          Text('${e['diamonds']} diamonds · INR ${(e['inr'] as num).toStringAsFixed(2)}', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)),
          Text(host['on'] == true ? 'You are live as a host. You keep ${e['sharePct']}% of what joiners pay.' : 'Turn on host mode in Connect Rooms to earn ${e['sharePct']}% of what joiners pay.', style: const TextStyle(color: Colors.white70, fontSize: 12)),
        ])),
      ]),
    );
  }
}
