import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';
import 'call.dart';

const _cardTints = [Color(0xFFE6F4FF), Color(0xFFFFEEF6), Color(0xFFFFF7DD), Color(0xFFFCEDEA), Color(0xFFEDE8FF), Color(0xFFE5F8EE)];

/// Making Rooms home: open 3-person rooms (RJ + boy + girl), 5 minutes each.
class MakingScreen extends ConsumerWidget {
  const MakingScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rooms = ref.watch(makingRoomsProvider).value ?? [];
    final me = ref.watch(makingMeProvider).value;
    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(makingRoomsProvider);
        ref.invalidate(makingMeProvider);
      },
      child: CustomScrollView(slivers: [
        SliverToBoxAdapter(child: _Banner(me: me)),
        const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.fromLTRB(18, 20, 18, 8), child: Text('Experts will make your Baatchit friend', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: kInk)))),
        if (me?['current'] != null)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
              child: FilledButton.tonalIcon(onPressed: () => context.push('/making/room/${me!['current']['id']}'), icon: const Icon(Icons.login), label: const Text('Back to your room')),
            ),
          ),
        if (rooms.isEmpty)
          const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(30), child: Text('No open rooms right now. Pull down to refresh.', textAlign: TextAlign.center, style: TextStyle(color: Colors.black45))))
        else
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 24),
            sliver: SliverGrid.builder(
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, mainAxisSpacing: 12, crossAxisSpacing: 12, mainAxisExtent: 284),
              itemCount: rooms.length,
              itemBuilder: (_, i) => _RoomCard(room: rooms[i], tint: _cardTints[i % _cardTints.length]),
            ),
          ),
      ]),
    );
  }
}

class _Banner extends ConsumerWidget {
  const _Banner({this.me});
  final Json? me;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final p = ref.watch(meProvider).value;
    return Container(
      padding: EdgeInsets.fromLTRB(14, MediaQuery.of(context).padding.top + 8, 14, 14),
      decoration: const BoxDecoration(gradient: LinearGradient(colors: [Color(0xFF8E5BFF), Color(0xFF5B2DD6)], begin: Alignment.topLeft, end: Alignment.bottomRight)),
      child: Column(children: [
        Row(children: [
          GestureDetector(onTap: () => context.push('/me'), child: Avatar(p?['avatar'] ?? '🙂', size: 44)),
          const SizedBox(width: 10),
          const CoinPill(),
          const Spacer(),
          _RoundBtn(Icons.play_arrow_rounded, () => _howItWorks(context)),
          const SizedBox(width: 10),
          _RoundBtn(Icons.add, () => _applyPopup(context, me)),
        ]),
        const SizedBox(height: 6),
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
          const Text('🎤', style: TextStyle(fontSize: 46)),
          const Expanded(child: Text('Baatchit Making\nRooms', textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w900, height: 1.1))),
          const Text('💞', style: TextStyle(fontSize: 46)),
        ]),
        const SizedBox(height: 6),
        Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(14)), child: const Text('FREE to join · 5 min dates', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
      ]),
    );
  }
}

class _RoundBtn extends StatelessWidget {
  const _RoundBtn(this.icon, this.onTap);
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(color: Colors.white, borderRadius: BorderRadius.circular(18), child: InkWell(borderRadius: BorderRadius.circular(18), onTap: onTap, child: SizedBox(width: 52, height: 52, child: Icon(icon, color: kPurple, size: 30))));
}

void _howItWorks(BuildContext c) => showModalBottomSheet<void>(
      context: c,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => const Padding(
        padding: EdgeInsets.all(22),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('How a date works', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          SizedBox(height: 12),
          Text('1. Pick an open room and take the boy or girl seat.\n2. When all 3 seats are full (RJ, boy, girl) the 5 minute date starts.\n3. Stay the full 5 minutes and it counts as a date.\n4. After 5 dates you can apply to become an RJ.', style: TextStyle(fontSize: 15, height: 1.5)),
        ]),
      ),
    );

void _applyPopup(BuildContext c, Json? me) => showDialog<void>(
      context: c,
      builder: (ctx) {
        final n = (me?['datesCompleted'] ?? 0) as int;
        final needed = (me?['needed'] ?? 5) as int;
        final status = '${me?['rjStatus'] ?? 'none'}';
        final isRj = me?['isRj'] == true;
        final can = me?['canApply'] == true;
        return Dialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          child: Padding(
            padding: const EdgeInsets.all(22),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Be a Baatchit Making Expert', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
              const SizedBox(height: 10),
              Row(children: [const Text('🧑‍🎤😎👩‍🎤', style: TextStyle(fontSize: 22)), const SizedBox(width: 8), Text(isRj ? 'You are an RJ' : '$n of $needed dates done', style: const TextStyle(color: Colors.black54))]),
              const SizedBox(height: 10),
              ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: (n / needed).clamp(0, 1).toDouble(), minHeight: 8, color: kPurple, backgroundColor: const Color(0xFFEDE8FF))),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: (can || status == 'pending')
                    ? () {
                        Navigator.pop(ctx);
                        c.push('/making/apply');
                      }
                    : null,
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF2F8CFF), minimumSize: const Size.fromHeight(52), shape: const StadiumBorder()),
                child: Text(isRj ? 'You are approved' : status == 'pending' ? 'Application in review' : can ? 'Apply' : 'Complete ${needed - n} more dates to apply', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              ),
            ]),
          ),
        );
      },
    );

class _RoomCard extends StatelessWidget {
  const _RoomCard({required this.room, required this.tint});
  final Json room;
  final Color tint;
  @override
  Widget build(BuildContext context) {
    final seats = Map<String, dynamic>.from(room['seats'] as Map);
    final rj = Map<String, dynamic>.from(seats['rj'] as Map);
    final info = Map<String, dynamic>.from(room['rj'] as Map);
    Widget seat(Map? p, String fallback) => p == null
        ? Container(width: 40, height: 40, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white, border: Border.all(color: kPurple.withValues(alpha: .4), width: 2)), child: Icon(Icons.add, color: kPurple.withValues(alpha: .6), size: 20))
        : Container(decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 3)), child: Avatar('${p['avatar']}', size: 40));
    return Container(
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22), boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 8, offset: Offset(0, 2))]),
      child: Column(children: [
        Stack(clipBehavior: Clip.none, children: [
          Container(height: 118, decoration: BoxDecoration(color: tint, borderRadius: const BorderRadius.vertical(top: Radius.circular(22)))),
          if (info['verified'] == true) const Positioned(right: 8, top: 8, child: Icon(Icons.verified, color: Color(0xFF19B36B), size: 26)),
          Positioned.fill(child: Align(alignment: const Alignment(0, -.2), child: Avatar('${rj['avatar']}', size: 78, ring: true, online: true))),
          Positioned(left: 14, bottom: 6, child: seat(seats['boy'] as Map?, '🙂')),
          Positioned(right: 14, bottom: 6, child: seat(seats['girl'] as Map?, '👩')),
          Positioned(bottom: -9, left: 0, right: 0, child: Center(child: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 3)]), child: Text(langLabel['${room['language']}'] ?? '${room['language']}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700))))),
        ]),
        const SizedBox(height: 14),
        Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: Text('${rj['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
        Text('✦ ${info['level']}', style: const TextStyle(color: Colors.black45, fontWeight: FontWeight.w600, fontSize: 13)),
        const SizedBox(height: 4),
        Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: const Color(0xFFF1F1F4), borderRadius: BorderRadius.circular(14)), child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.star_rounded, size: 16, color: Colors.black38), const SizedBox(width: 4), Text('${info['rating']}', style: const TextStyle(fontWeight: FontWeight.w800))])),
        const Spacer(),
        Padding(
          padding: const EdgeInsets.fromLTRB(10, 0, 10, 12),
          child: FilledButton(
            onPressed: () {
              if (room['demo'] == true) return toast(context, 'Demo room. Real rooms appear when an approved RJ goes live.');
              context.push('/making/room/${room['id']}');
            },
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF5B2DD6), minimumSize: const Size.fromHeight(46), shape: const StadiumBorder()),
            child: const Text('Join Room', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          ),
        ),
      ]),
    );
  }
}

/// One room: three seats, 5 minute countdown, join/leave, rating after a finished date.
class MakingRoomScreen extends ConsumerStatefulWidget {
  const MakingRoomScreen({super.key, required this.roomId});
  final String roomId;
  @override
  ConsumerState<MakingRoomScreen> createState() => _MakingRoomState();
}

class _MakingRoomState extends ConsumerState<MakingRoomScreen> {
  Json? room;
  String? error;
  Timer? _poll, _tick;
  StreamSubscription<Json>? _sub;
  int offsetMs = 0; // server clock minus local clock
  int remaining = 0;
  MediaSession? media;
  bool rated = false;

  @override
  void initState() {
    super.initState();
    _load();
    _poll = Timer.periodic(const Duration(seconds: 4), (_) => _load());
    _tick = Timer.periodic(const Duration(milliseconds: 500), (_) => _recalc());
    _sub = Realtime.i.events.stream.listen((m) {
      final t = '${m['t']}';
      if (t.startsWith('making:') && m['room'] is Map && (m['room'] as Map)['id'] == widget.roomId) _set(Map<String, dynamic>.from(m['room'] as Map));
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _tick?.cancel();
    _sub?.cancel();
    media?.close();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      _set(Map<String, dynamic>.from(await Api.i.get('/making/${widget.roomId}') as Map));
    } on ApiError catch (e) {
      if (mounted) setState(() => error = e.message);
    }
  }

  void _set(Json r) {
    if (!mounted) return;
    offsetMs = ((r['serverNow'] ?? 0) as int) - DateTime.now().millisecondsSinceEpoch;
    final wasLive = room?['status'] == 'live';
    setState(() => room = r);
    _recalc();
    if (r['status'] == 'live' && !wasLive && _mySeat != null && media == null) {
      MediaSession.join(widget.roomId, video: false).then((m) => media = m, onError: (_) {});
    }
    if (r['status'] == 'ended') {
      media?.close();
      media = null;
      ref.invalidate(makingMeProvider);
      ref.invalidate(meProvider);
    }
  }

  void _recalc() {
    if (room == null || room!['status'] != 'live' || !mounted) return;
    final end = (room!['endsAt'] ?? 0) as int;
    setState(() => remaining = (end - (DateTime.now().millisecondsSinceEpoch + offsetMs)).clamp(0, 1 << 40));
  }

  String? get _mySeat {
    final id = ref.read(meProvider).value?['id'];
    final s = Map<String, dynamic>.from((room?['seats'] ?? {}) as Map);
    for (final k in ['rj', 'boy', 'girl']) {
      if (s[k] != null && (s[k] as Map)['id'] == id) return k;
    }
    return null;
  }

  Future<void> _join(String seat) async {
    try {
      _set(Map<String, dynamic>.from(await Api.i.post('/making/${widget.roomId}/join', {'seat': seat}) as Map));
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
  }

  Future<void> _leave() async {
    try {
      await Api.i.post('/making/${widget.roomId}/leave');
    } catch (_) {}
    if (mounted) context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final r = room;
    if (r == null) return Scaffold(appBar: AppBar(), body: Center(child: Text(error ?? 'Loading...')));
    final seats = Map<String, dynamic>.from(r['seats'] as Map);
    final status = '${r['status']}';
    final mine = _mySeat;
    final me = ref.watch(meProvider).value;
    final gender = me?['gender'];
    final mm = (remaining ~/ 60000).toString().padLeft(2, '0'), ss = ((remaining ~/ 1000) % 60).toString().padLeft(2, '0');
    final total = ((r['durationSec'] ?? 300) as int) * 1000;
    final ended = status == 'ended';
    final done = ended && r['endReason'] == 'completed';
    Widget seat(String key, String label) {
      final p = seats[key] as Map?;
      return Column(children: [
        p == null ? Container(width: 86, height: 86, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white24, border: Border.all(color: Colors.white54, width: 2)), child: const Icon(Icons.add, color: Colors.white70, size: 34)) : Avatar('${p['avatar']}', size: 86, ring: key == 'rj', online: true),
        const SizedBox(height: 8),
        Text(p == null ? 'Empty' : '${p['name']}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
        Text(label, style: const TextStyle(color: Colors.white60, fontSize: 12)),
        if (p == null && mine == null && !ended && status == 'waiting' && key != 'rj' && ((key == 'boy' && gender == 'male') || (key == 'girl' && gender == 'female')))
          Padding(padding: const EdgeInsets.only(top: 6), child: FilledButton(onPressed: () => _join(key), style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: kPurple), child: const Text('Take seat'))),
      ]);
    }

    return Scaffold(
      backgroundColor: const Color(0xFF3B1C9E),
      appBar: AppBar(backgroundColor: Colors.transparent, foregroundColor: Colors.white, title: Text('${r['title']}'), actions: [if (!ended) TextButton(onPressed: _leave, child: const Text('Leave', style: TextStyle(color: Colors.white)))]),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(children: [
          Text(ended ? (done ? 'Date complete 🎉' : (r['endReason'] == 'cancelled' ? 'Room closed by RJ' : 'Date ended early')) : status == 'live' ? 'Date in progress' : 'Waiting for ${seats['boy'] == null && seats['girl'] == null ? 'a boy and a girl' : seats['boy'] == null ? 'a boy' : 'a girl'}', style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900)),
          const SizedBox(height: 18),
          SizedBox(
            width: 150,
            height: 150,
            child: Stack(alignment: Alignment.center, children: [
              SizedBox(width: 150, height: 150, child: CircularProgressIndicator(value: status == 'live' ? remaining / total : (ended ? 0 : 1), strokeWidth: 9, color: const Color(0xFFFFC36B), backgroundColor: Colors.white12)),
              Text(status == 'live' ? '$mm:$ss' : '${(total ~/ 60000).toString().padLeft(2, '0')}:00', style: const TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w900)),
            ]),
          ),
          const SizedBox(height: 28),
          Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, crossAxisAlignment: CrossAxisAlignment.start, children: [seat('boy', 'Boy'), seat('rj', 'RJ'), seat('girl', 'Girl')]),
          const Spacer(),
          if (done && mine != null && mine != 'rj' && !rated) ...[
            const Text('Rate your RJ', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (var i = 1; i <= 5; i++)
                IconButton(
                    onPressed: () async {
                      try {
                        await Api.i.post('/making/${widget.roomId}/rate', {'stars': i});
                      } catch (_) {}
                      setState(() => rated = true);
                    },
                    icon: const Icon(Icons.star_rounded, color: Color(0xFFFFC36B), size: 38)),
            ]),
          ],
          if (ended) FilledButton(onPressed: () => context.pop(), style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: kPurple, minimumSize: const Size.fromHeight(50)), child: const Text('Back to rooms')),
          if (!ended && mine == null && gender == null) const Text('Set your gender in your profile to take a seat.', style: TextStyle(color: Colors.white70)),
        ]),
      ),
    );
  }
}

/// RJ application: record a short audio sample (MOCK recorder, see docs), submit, then "Audio Received".
class RjApplyScreen extends ConsumerStatefulWidget {
  const RjApplyScreen({super.key});
  @override
  ConsumerState<RjApplyScreen> createState() => _RjApplyState();
}

class _RjApplyState extends ConsumerState<RjApplyScreen> {
  bool recording = false, sent = false, hasSample = false;
  int secs = 0;
  Timer? _t;
  String? err;

  void _toggle() {
    if (recording) {
      _t?.cancel();
      setState(() {
        recording = false;
        hasSample = secs >= 3;
        if (!hasSample) err = 'Record at least 3 seconds';
      });
    } else {
      setState(() {
        recording = true;
        secs = 0;
        err = null;
        hasSample = false;
      });
      _t = Timer.periodic(const Duration(seconds: 1), (_) => setState(() => secs++));
    }
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  Future<void> _submit() async {
    try {
      // MOCK recorder: sends a placeholder reference. Production: record with the `record` package, upload to S3, send the URL.
      await Api.i.post('/making/rj/apply', {'sample': 'mock-audio-${secs}s'});
      ref.invalidate(makingMeProvider);
      if (mounted) setState(() => sent = true);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (sent) {
      return Scaffold(
        backgroundColor: const Color(0xFF4A22AA),
        body: SafeArea(
          child: Column(children: [
            Align(alignment: Alignment.centerLeft, child: IconButton(onPressed: () => context.pop(), icon: const Icon(Icons.close, color: Colors.white))),
            const SizedBox(height: 50),
            const Icon(Icons.schedule_rounded, color: Color(0xFFB9A2FF), size: 130),
            const SizedBox(height: 30),
            const Text('Audio Received', style: TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            const Padding(padding: EdgeInsets.symmetric(horizontal: 40), child: Text('The Baatchit team will review and decide within 48 hours', textAlign: TextAlign.center, style: TextStyle(color: Colors.white, fontSize: 20, height: 1.3))),
          ]),
        ),
      );
    }
    final me = ref.watch(makingMeProvider).value;
    final pending = me?['rjStatus'] == 'pending';
    return Scaffold(
      appBar: AppBar(title: const Text('Apply to be an RJ')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(children: [
          const Text('Introduce yourself in 10 to 30 seconds. Tell us why you would be a great Making Room host.', textAlign: TextAlign.center, style: TextStyle(fontSize: 16)),
          const Spacer(),
          GestureDetector(
            onTap: pending ? null : _toggle,
            child: AnimatedContainer(duration: const Duration(milliseconds: 250), width: recording ? 140 : 120, height: recording ? 140 : 120, decoration: BoxDecoration(shape: BoxShape.circle, color: recording ? const Color(0xFFE53935) : kPurple, boxShadow: [BoxShadow(color: (recording ? Colors.red : kPurple).withValues(alpha: .4), blurRadius: 24)]), child: Icon(recording ? Icons.stop_rounded : Icons.mic_rounded, color: Colors.white, size: 58)),
          ),
          const SizedBox(height: 16),
          Text(recording ? 'Recording... ${secs}s' : hasSample ? 'Recorded ${secs}s' : pending ? 'Your application is in review' : 'Tap to record', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
          if (err != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(err!, style: const TextStyle(color: Colors.red))),
          const Spacer(),
          FilledButton(onPressed: hasSample && !pending ? _submit : null, style: FilledButton.styleFrom(backgroundColor: kPink, minimumSize: const Size.fromHeight(52), shape: const StadiumBorder()), child: const Text('Submit application', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
        ]),
      ),
    );
  }
}
