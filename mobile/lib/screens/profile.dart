import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(meProvider).value ?? {};
    final langs = ((me['languages'] ?? []) as List).cast<String>();
    final cards = <Widget>[
      _Card(const Color(0xFF0A2BC4), Colors.white, [
        const Text('Baatchit', style: TextStyle(color: Colors.white, fontSize: 24, fontStyle: FontStyle.italic, fontWeight: FontWeight.w900)),
        const Text('Level 4', style: TextStyle(color: Colors.white, fontSize: 44, fontWeight: FontWeight.w900)),
        Container(margin: const EdgeInsets.symmetric(vertical: 10), padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(40)), child: const Text('🛡️ 🎤  666', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900))),
        const Text('Badge', style: TextStyle(color: Colors.white70)),
        const Text('Awesome Talker', style: TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
        const SizedBox(height: 10),
        FilledButton(onPressed: () => context.push('/coins'), style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF0A2BC4), shape: const StadiumBorder()), child: const Text('Level up')),
      ]),
      _Card(const Color(0xFFD3CEFF), const Color(0xFF3B2BA0), [
        const Row(children: [Icon(Icons.person, color: Color(0xFF3B2BA0), size: 32), SizedBox(width: 6), Text('2', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w900))]),
        const Spacer(),
        const Text('Voice verified\nmember', style: TextStyle(color: Color(0xFF3B2BA0), fontSize: 26, fontWeight: FontWeight.w900)),
        const SizedBox(height: 30),
      ]),
      _Card(const Color(0xFF9B6BF2), Colors.white, [
        const Text('Verified by\nvoice check', style: TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w900), textAlign: TextAlign.center),
        const Padding(padding: EdgeInsets.all(14), child: Avatar('🧑', size: 110)),
        const Text('110 RP', style: TextStyle(color: Colors.white, fontSize: 44, fontWeight: FontWeight.w900)),
        const Text('Respect points', style: TextStyle(color: Colors.white)),
      ]),
      _Card(const Color(0xFF1B1055), Colors.white, [
        const Text('🪐', style: TextStyle(fontSize: 90)),
        const Spacer(),
        const Text('My personality', style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        FilledButton(onPressed: () {}, style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: kInk, shape: const StadiumBorder()), child: const Text('View')),
      ]),
    ];
    return Scaffold(
      endDrawer: const _MenuDrawer(),
      body: SafeArea(
        child: Builder(
          builder: (ctx) => ListView(children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 12, 4),
              child: Row(children: [
                IconButton(onPressed: () => context.pop(), icon: const Icon(Icons.arrow_back_ios_new)),
                const Spacer(),
                GestureDetector(
                  onTap: () => context.push('/gifts'),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    decoration: BoxDecoration(color: const Color(0xFFF6F6F9), borderRadius: BorderRadius.circular(99)),
                    child: Row(children: [
                      const Icon(Icons.account_balance_wallet, color: Color(0xFFF59A1B)),
                      Text(' ₹${((me['diamonds'] ?? 0) * 0.1).toStringAsFixed(0)}', style: const TextStyle(fontSize: 18)),
                      Container(width: 1, height: 22, margin: const EdgeInsets.symmetric(horizontal: 12), color: Colors.black12),
                      const CoinDot(size: 24),
                      Text(' ${me['coins'] ?? 0} ', style: const TextStyle(fontSize: 18)),
                      const Icon(Icons.add_circle, color: Colors.black26),
                    ]),
                  ),
                ),
                IconButton(onPressed: () => Scaffold.of(ctx).openEndDrawer(), icon: const Icon(Icons.menu, size: 32)),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                Stack(children: [
                  Avatar('${me['avatar'] ?? '🙂'}', size: 86),
                  Positioned(right: -2, bottom: -2, child: CircleAvatar(radius: 17, backgroundColor: Colors.black, child: IconButton(padding: EdgeInsets.zero, onPressed: () => context.push('/profile/edit'), icon: const Icon(Icons.edit, color: Colors.white, size: 16)))),
                ]),
                const Spacer(),
                _Stat('${me['followers'] ?? 0}', 'Followers'),
                const SizedBox(width: 24),
                _Stat('${me['following'] ?? 0}', 'Following'),
                const SizedBox(width: 8),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [Text('${me['name'] ?? ''}', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)), const SizedBox(width: 6), if (me['verified'] == true) const Icon(Icons.verified, color: Color(0xFF3BB0F5))]),
                const SizedBox(height: 4),
                Text('🎂 18+   📍 India   ${langs.join(', ')}', style: const TextStyle(color: Colors.black45, fontSize: 16)),
              ]),
            ),
            const SizedBox(height: 18),
            SizedBox(height: 360, child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 14), children: cards)),
            const SizedBox(height: 14),
            _Tile(Icons.translate, 'App Language', () => toast(context, 'English, Hindi and Malayalam planned; strings are not translated yet')),
            const SizedBox(height: 30),
          ]),
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.n, this.l);
  final String n, l;
  @override
  Widget build(BuildContext context) => Column(children: [Text(n, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)), Text(l, style: const TextStyle(color: Colors.black45, fontSize: 16))]);
}

class _Card extends StatelessWidget {
  const _Card(this.bg, this.fg, this.children);
  final Color bg, fg;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Container(
        width: 250,
        margin: const EdgeInsets.only(right: 12),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(26)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.center, mainAxisAlignment: MainAxisAlignment.center, children: children),
      );
}

class _Tile extends StatelessWidget {
  const _Tile(this.icon, this.text, this.onTap);
  final IconData icon;
  final String text;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => GestureDetector(
        onTap: onTap,
        child: Container(
          margin: const EdgeInsets.symmetric(horizontal: 16),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: const Color(0xFFF6F6F9), borderRadius: BorderRadius.circular(20)),
          child: Row(children: [CircleAvatar(backgroundColor: Colors.black, child: Icon(icon, color: Colors.white)), const SizedBox(width: 12), Text(text, style: const TextStyle(fontSize: 18)), const Spacer(), const Icon(Icons.chevron_right)]),
        ),
      );
}

class _MenuDrawer extends ConsumerWidget {
  const _MenuDrawer();
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Widget item(IconData i, String t, VoidCallback f, {Color? color}) => ListTile(leading: Icon(i, color: color ?? kInk), title: Text(t, style: TextStyle(fontSize: 18, color: color)), onTap: () {
          Navigator.pop(context);
          f();
        });
    Widget head(String t) => Padding(padding: const EdgeInsets.fromLTRB(16, 14, 16, 4), child: Text(t, style: const TextStyle(color: Colors.black45)));
    return Drawer(
      child: SafeArea(
        child: ListView(children: [
          head('Quick links'),
          item(Icons.thumb_down, 'Warnings', () => toast(context, 'Strikes: ${ref.read(meProvider).value?['strikes'] ?? 0} (3 = suspension)'), color: const Color(0xFFE5265E)),
          item(Icons.account_balance_wallet, 'Wallet', () => context.push('/coins'), color: const Color(0xFFF59A1B)),
          item(Icons.swap_horiz, 'Transactions', () => context.push('/transactions'), color: const Color(0xFF1C6BE0)),
          const Divider(),
          head('Help & Support'),
          item(Icons.support_agent, 'Customer Support', () => toast(context, 'support@yourdomain.example (set this)'), color: kPink),
          head('Profile'),
          item(Icons.manage_accounts, 'Edit Profile', () => context.push('/profile/edit'), color: kPurple),
          Container(
            color: const Color(0xFFF8F8F8),
            child: Column(children: [
              head('Other'),
              item(Icons.block, 'Blocked Chats', () => context.push('/blocked')),
              item(Icons.favorite, 'Feedback', () => toast(context, 'Thanks! Feedback form is a stub')),
              item(Icons.privacy_tip, 'Privacy Policy', () => context.push('/legal/privacy')),
              item(Icons.description, 'Terms of Use', () => context.push('/legal/terms')),
              item(Icons.groups, 'Community Guidelines', () => context.push('/legal/guidelines')),
              item(Icons.translate, 'App Language', () => toast(context, 'Language switch not wired yet')),
              item(Icons.smart_toy, 'AI companion', () => context.push('/ai')),
              item(Icons.logout, 'Log out', () async {
                Realtime.i.close();
                await Api.i.setToken(null);
              }),
              item(Icons.delete_forever, 'Delete account (30-day grace)', () async {
                final ok = await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: const Text('Delete account?'), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Delete'))]));
                if (ok == true) {
                  await Api.i.del('/me');
                  await Api.i.setToken(null);
                }
              }, color: Colors.red),
            ]),
          ),
        ]),
      ),
    );
  }
}

class UserScreen extends ConsumerWidget {
  const UserScreen({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final u = ref.watch(userProvider(id)).value ?? {};
    final langs = ((u['languages'] ?? []) as List).cast<String>();
    Future<void> run(Future<dynamic> Function() f, String ok) async {
      try {
        await f();
        ref.invalidate(userProvider(id));
        if (context.mounted) toast(context, ok);
      } on ApiError catch (e) {
        if (context.mounted) toast(context, e.message);
      }
    }

    return Scaffold(
      appBar: AppBar(),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Row(children: [Avatar('${u['avatar'] ?? '🙂'}', size: 96, ring: true), const Spacer(), _Stat('${u['followers'] ?? 0}', 'Followers'), const SizedBox(width: 24), _Stat('${u['following'] ?? 0}', 'Following')]),
        const SizedBox(height: 12),
        Row(children: [Text('${u['name'] ?? ''}', style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w900)), const SizedBox(width: 6), if (u['verified'] == true) const Icon(Icons.verified, color: Color(0xFF3BB0F5))]),
        const Text('New users typically reply within 30 minutes', style: TextStyle(color: Colors.black45)),
        const SizedBox(height: 12),
        Row(children: [
          FilledButton.icon(onPressed: () => run(() => Api.i.post('/follow/$id'), 'Following'), icon: const Icon(Icons.add_circle_outline), label: const Text('Follow'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF4DA3FF))),
          const SizedBox(width: 10),
          FilledButton.icon(onPressed: () => run(() => Api.i.post('/friends/$id'), 'Friend added'), icon: const Icon(Icons.add), label: const Text('Add friend'), style: FilledButton.styleFrom(backgroundColor: kPink)),
          const SizedBox(width: 10),
          IconButton.filledTonal(onPressed: () => context.push('/chat/$id'), icon: const Icon(Icons.chat_bubble)),
        ]),
        const SizedBox(height: 20),
        Container(
          height: 260,
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(color: const Color(0xFFFFD27F), borderRadius: BorderRadius.circular(26)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.end, children: [
            const Text('My Languages', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: Color(0xFF4A2F10))),
            const SizedBox(height: 6),
            Wrap(spacing: 6, children: [for (final l in langs) Chip(label: Text(langLabel[l] ?? l))]),
          ]),
        ),
        const Divider(height: 40),
        ListTile(
          leading: const Icon(Icons.thumb_down, color: Color(0xFFE5265E), size: 30),
          title: const Text('Report this user'),
          onTap: () => run(() => Api.i.post('/reports', {'targetId': id, 'reason': 'reported from profile'}), 'Reported'),
        ),
        ListTile(leading: const Icon(Icons.block, size: 30), title: const Text('Block'), onTap: () => run(() => Api.i.post('/blocks/$id'), 'Blocked')),
      ]),
    );
  }
}
