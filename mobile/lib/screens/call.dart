import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:livekit_client/livekit_client.dart' as lk;
import '../core/api.dart';
import '../core/state.dart';
import '../core/widgets.dart';

/// LiveKit session. When the backend has no LIVEKIT_* keys it answers {mock:true} and we run without media.
class MediaSession {
  MediaSession._(this.room, this.mock);
  final lk.Room? room;
  final bool mock;

  static Future<MediaSession> join(String roomId, {required bool video}) async {
    final t = Map<String, dynamic>.from(await Api.i.post('/rtc/token', {'roomId': roomId}) as Map);
    if (t['mock'] == true) return MediaSession._(null, true);
    final room = lk.Room();
    await room.connect(t['url'] as String, t['token'] as String);
    try {
      await room.localParticipant?.setMicrophoneEnabled(true);
      if (video) await room.localParticipant?.setCameraEnabled(true);
    } catch (_) {}
    return MediaSession._(room, false);
  }

  Future<void> setMuted(bool m) async => room?.localParticipant?.setMicrophoneEnabled(!m);
  Future<void> close() async => room?.disconnect();
}

class CallScreen extends ConsumerStatefulWidget {
  const CallScreen({super.key, required this.match});
  final Map<String, dynamic> match;
  @override
  ConsumerState<CallScreen> createState() => _CallState();
}

class _CallState extends ConsumerState<CallScreen> {
  int sec = 0;
  bool muted = false, ended = false;
  Timer? timer;
  MediaSession? media;
  StreamSubscription<Map<String, dynamic>>? sub;
  Map<String, dynamic> get call => Map<String, dynamic>.from(widget.match['call'] as Map);
  String get peerId => '${widget.match['peer']}';

  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) => mounted ? setState(() => sec++) : null);
    sub = Realtime.i.events.stream.listen((m) {
      if (m['t'] == 'ended' && mounted && !ended) {
        ended = true;
        toast(context, m['reason'] == 'coins' ? 'Call ended: out of coins' : 'Call ended');
        context.pop();
      }
    });
    MediaSession.join('${call['id']}', video: call['mode'] == 'video').then((m) => mounted ? setState(() => media = m) : m.close()).catchError((_) => null);
  }

  @override
  void dispose() {
    timer?.cancel();
    sub?.cancel();
    media?.close();
    super.dispose();
  }

  Future<void> run(Future<dynamic> Function() f, String ok) async {
    try {
      await f();
      if (mounted) toast(context, ok);
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final peer = ref.watch(userProvider(peerId)).value ?? {};
    String p(int n) => n.toString().padLeft(2, '0');
    return Scaffold(
      body: Container(
        width: double.infinity,
        decoration: const BoxDecoration(gradient: RadialGradient(center: Alignment(-.4, -.6), radius: 1.4, colors: [Color(0xFF7A0F5C), Color(0xFF35073A)])),
        child: SafeArea(
          child: Column(children: [
            const SizedBox(height: 40),
            Avatar('${peer['avatar'] ?? '🙂'}', size: 150, ring: true),
            const SizedBox(height: 16),
            Text('${peer['name'] ?? ''}', style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w900)),
            Text('${call['mode']} call${media == null || media!.mock ? ' (demo: no media server keys)' : ''}', style: const TextStyle(color: Colors.white70)),
            const SizedBox(height: 8),
            Text('${p(sec ~/ 60)}:${p(sec % 60)}', style: const TextStyle(color: Colors.white, fontSize: 40, fontWeight: FontWeight.w800)),
            const SizedBox(height: 16),
            Container(margin: const EdgeInsets.all(16), padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)), child: Text('Guess Me: ${widget.match['icebreaker']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
            const Spacer(),
            Wrap(spacing: 10, runSpacing: 10, alignment: WrapAlignment.center, children: [
              _B(muted ? Icons.mic_off : Icons.mic, muted ? 'Unmute' : 'Mute', () {
                setState(() => muted = !muted);
                media?.setMuted(muted);
              }),
              _B(Icons.card_giftcard, 'Gift', () => run(() => Api.i.post('/gifts/send', {'giftId': 'heart', 'to': peerId}), 'Sent a gift')),
              _B(Icons.person_add, 'Friend', () => run(() => Api.i.post('/friends/$peerId'), 'Friend added')),
              _B(Icons.flag, 'Report', () => run(() => Api.i.post('/reports', {'targetId': peerId, 'reason': 'reported in call', 'context': call['id']}), 'Reported')),
              _B(Icons.block, 'Block', () => run(() => Api.i.post('/blocks/$peerId'), 'Blocked')),
            ]),
            const SizedBox(height: 18),
            FloatingActionButton.large(
              backgroundColor: const Color(0xFFE8264A),
              onPressed: () {
                Realtime.i.send({'t': 'end', 'to': peerId, 'callId': call['id']});
                ended = true;
                context.pop();
              },
              child: const Icon(Icons.call_end, color: Colors.white, size: 36),
            ),
            const SizedBox(height: 24),
          ]),
        ),
      ),
    );
  }
}

class _B extends StatelessWidget {
  const _B(this.icon, this.label, this.onTap);
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: Padding(padding: const EdgeInsets.all(6), child: Column(children: [CircleAvatar(radius: 26, backgroundColor: Colors.white24, child: Icon(icon, color: Colors.white)), const SizedBox(height: 4), Text(label, style: const TextStyle(color: Colors.white70, fontSize: 12))])),
      );
}
