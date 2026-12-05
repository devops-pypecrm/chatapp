import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

class ConnectScreen extends ConsumerStatefulWidget {
  const ConnectScreen({super.key});
  @override
  ConsumerState<ConnectScreen> createState() => _ConnectState();
}

class _ConnectState extends ConsumerState<ConnectScreen> {
  String cat = 'Top';
  static const spots = [Alignment(-.8, -.85), Alignment(.75, -.95), Alignment(-.15, -.35), Alignment(.8, -.1), Alignment(-.85, .25), Alignment(0, .5), Alignment(.8, .65), Alignment(-.7, .9), Alignment(.1, .95)];

  String lang(Map me) {
    if (['Top', '#merawalaBaatchit', 'Celeb', 'LiveVideo'].contains(cat)) {
      final l = (me['languages'] as List?) ?? [];
      return l.isEmpty ? 'Hindi' : '${l.first}';
    }
    return cat;
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(meProvider).value ?? {};
    final cfg = ref.watch(configProvider).value;
    final users = ref.watch(onlineProvider).value ?? [];
    final myLangs = ((me['languages'] as List?) ?? []).cast<String>();
    final cats = ['Top', '#merawalaBaatchit', 'Celeb', ...(myLangs.isEmpty ? ['Hindi', 'Malayalam'] : myLangs), 'LiveVideo'];
    final dark = cat == 'Top' || cat == '#merawalaBaatchit';
    final shown = users.where((u) => ['Top', '#merawalaBaatchit', 'Celeb'].contains(cat) || (cat == 'LiveVideo' ? u['mode'] == 'video' : u['language'] == cat)).take(9).toList();
    final prices = (cfg?['prices'] as Map?) ?? {'audio': 30, 'video': 90, 'chat': '10 / 4 msg'};
    return Column(children: [
      Container(
        color: kPink,
        padding: EdgeInsets.fromLTRB(14, MediaQuery.of(context).padding.top + 8, 14, 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            GestureDetector(onTap: () => context.push('/me'), child: CircleAvatar(radius: 21, backgroundColor: Colors.white, child: Text('${me['avatar'] ?? '🙂'}', style: const TextStyle(fontSize: 22)))),
            const SizedBox(width: 8),
            const CoinPill(),
            const Spacer(),
            CircleAvatar(backgroundColor: Colors.white, child: IconButton(onPressed: () => context.go('/live'), icon: const Icon(Icons.search, color: kInk))),
            const SizedBox(width: 8),
            CircleAvatar(backgroundColor: Colors.white, child: IconButton(onPressed: () => showHostSheet(context, ref), icon: const Icon(Icons.add, color: kInk))),
          ]),
          const SizedBox(height: 8),
          const Text('Baatchit\nConnect Rooms', style: TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w900, height: 1.05)),
        ]),
      ),
      Container(
        color: const Color(0xFFB58CFF),
        height: 56,
        child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9), children: [
          for (final c in cats)
            GestureDetector(
              onTap: () => setState(() => cat = c),
              child: Container(
                margin: const EdgeInsets.only(right: 8),
                padding: const EdgeInsets.symmetric(horizontal: 16),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: c == cat ? kPurple : (c == 'Celeb' ? null : Colors.white),
                  gradient: c == 'Celeb' && c != cat ? const LinearGradient(colors: [Color(0xFFF7C948), Color(0xFFE59A1B)]) : null,
                  borderRadius: BorderRadius.circular(99),
                ),
                child: Text(c, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16, color: c == cat ? Colors.white : (c == 'LiveVideo' ? const Color(0xFFE8261C) : c == 'Celeb' ? Colors.white : const Color(0xFF2A8BB4)))),
              ),
            ),
        ]),
      ),
      Expanded(
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 400),
          decoration: BoxDecoration(gradient: dark ? const RadialGradient(center: Alignment(-.4, -.6), radius: 1.3, colors: [Color(0xFF7A0F5C), Color(0xFF4D0A45), Color(0xFF35073A)]) : const LinearGradient(colors: [Color(0xFFB58CFF), Color(0xFF7A45E0)], begin: Alignment.topLeft, end: Alignment.bottomRight)),
          child: shown.isEmpty
              ? const Center(child: Text('Nobody here yet. Try another language.', style: TextStyle(color: Colors.white)))
              : Stack(children: [
                  for (var i = 0; i < shown.length; i++)
                    Align(
                      alignment: spots[i],
                      child: GestureDetector(
                        onTap: () => shown[i]['demo'] == true ? toast(context, 'Demo persona. Real hosts appear when users go live as host.') : joinSheet(context, shown[i], prices),
                        child: Padding(
                          padding: const EdgeInsets.all(6),
                          child: Column(mainAxisSize: MainAxisSize.min, children: [
                            Avatar('${shown[i]['avatar']}', size: 88, ring: true, badge: '${shown[i]['language']}', modeIcon: shown[i]['mode'] == 'video' ? Icons.videocam : Icons.call),
                            const SizedBox(height: 14),
                            SizedBox(width: 100, child: Text('${shown[i]['name']}', textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, shadows: [Shadow(blurRadius: 3, color: Colors.black54)]))),
                          ]),
                        ),
                      ),
                    ),
                ]),
        ),
      ),
      Container(
        color: Colors.white,
        padding: const EdgeInsets.fromLTRB(10, 10, 10, 8),
        child: Row(children: [
          _Cta('Audio', Icons.call, '${prices['audio']} /min', const Color(0xFFE9F9FF), const Color(0xFF25B4E6), const Color(0xFF1393C4), () => Realtime.i.send({'t': 'match', 'language': lang(me), 'mode': 'audio'})),
          _Cta('Video', Icons.videocam, '${prices['video']} /min', const Color(0xFFF7ECFF), const Color(0xFFB25EF0), const Color(0xFF9A3FE0), () => Realtime.i.send({'t': 'match', 'language': lang(me), 'mode': 'video'})),
          _Cta('Chats', Icons.chat_bubble, '${prices['chat']}', const Color(0xFFFFEEF3), const Color(0xFFF06B92), const Color(0xFFE5265E), () => context.go('/chats')),
        ]),
      ),
    ]);
  }
}

class _Cta extends StatelessWidget {
  const _Cta(this.label, this.icon, this.price, this.bg, this.border, this.fg, this.onTap);
  final String label, price;
  final IconData icon;
  final Color bg, border, fg;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Expanded(
        child: GestureDetector(
          onTap: onTap,
          child: Container(
            margin: const EdgeInsets.symmetric(horizontal: 4),
            padding: const EdgeInsets.symmetric(vertical: 8),
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14), border: Border.all(color: border, width: 2)),
            child: Column(children: [
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(icon, color: fg, size: 20), const SizedBox(width: 4), Text(label, style: TextStyle(color: fg, fontSize: 19, fontWeight: FontWeight.w900))]),
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [const CoinDot(size: 14), const SizedBox(width: 4), Text(price, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Colors.black54))]),
            ]),
          ),
        ),
      );
}

/// Tap a host bubble: join their 1:1 room (the joiner pays per minute) or view the profile.
void joinSheet(BuildContext context, Map<String, dynamic> host, Map prices) {
  final video = host['mode'] == 'video';
  showModalBottomSheet<void>(
    context: context,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (c) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Avatar('${host['avatar']}', size: 80, ring: true),
          const SizedBox(height: 10),
          Text('${host['name']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          Text('${video ? 'Video' : 'Audio'} room · ${prices[video ? 'video' : 'audio']} coins per minute', style: const TextStyle(color: Colors.black54)),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: () {
              Navigator.pop(c);
              Realtime.i.send({'t': 'join-host', 'host': host['id']});
            },
            icon: Icon(video ? Icons.videocam : Icons.call),
            label: const Text('Join room'),
            style: FilledButton.styleFrom(backgroundColor: kPink, minimumSize: const Size.fromHeight(50), shape: const StadiumBorder()),
          ),
          TextButton(onPressed: () { Navigator.pop(c); context.push('/user/${host['id']}'); }, child: const Text('View profile')),
        ]),
      ),
    ),
  );
}

/// Host switch: open ONE 1:1 audio or video room. Joiners pay, you earn a share as diamonds.
void showHostSheet(BuildContext context, WidgetRef ref) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (c) => Consumer(builder: (c, ref, _) {
      final e = ref.watch(hostEarningsProvider).value;
      final host = Map<String, dynamic>.from((e?['host'] ?? {}) as Map);
      final on = host['on'] == true;
      final mode = '${host['mode'] ?? 'audio'}';
      Future<void> set(bool v, String m) async {
        try {
          await Api.i.post('/host', {'on': v, 'mode': m});
          ref.invalidate(hostEarningsProvider);
          ref.invalidate(onlineProvider);
        } on ApiError catch (err) {
          if (context.mounted) toast(context, err.message);
        }
      }

      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Be a host', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
            const SizedBox(height: 6),
            Text('People join your room and pay per minute. You earn ${e?['sharePct'] ?? 20}% as diamonds you can withdraw.', style: const TextStyle(color: Colors.black54)),
            const SizedBox(height: 10),
            SwitchListTile(contentPadding: EdgeInsets.zero, value: on, onChanged: (v) => set(v, mode), title: Text(on ? 'You are live as a host' : 'Go live as a host', style: const TextStyle(fontWeight: FontWeight.w800))),
            SegmentedButton<String>(segments: const [ButtonSegment(value: 'audio', label: Text('Audio'), icon: Icon(Icons.call)), ButtonSegment(value: 'video', label: Text('Video'), icon: Icon(Icons.videocam))], selected: {mode}, onSelectionChanged: (s) => set(on, s.first)),
            const SizedBox(height: 10),
            Text('Earned so far: ${e?['diamonds'] ?? 0} diamonds', style: const TextStyle(fontWeight: FontWeight.w700)),
          ]),
        ),
      );
    }),
  );
}
