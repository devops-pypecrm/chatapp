import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';
import 'call.dart';

/// Radio and Dumb Charades rooms, opened from Home cards (pushed page, no tab).
class LivePage extends StatelessWidget {
  const LivePage({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Live rooms')), body: const LiveScreen());
}

class LiveScreen extends ConsumerWidget {
  const LiveScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rooms = ref.watch(roomsProvider).value ?? [];
    return RefreshIndicator(
      onRefresh: () async => ref.invalidate(roomsProvider),
      child: ListView(children: [
        TabHeader(trailing: FilledButton.icon(onPressed: () => _create(context, ref), style: FilledButton.styleFrom(backgroundColor: kPink), icon: const Icon(Icons.mic), label: const Text('Go live'))),
        const SectionTitle('Live now'),
        if (rooms.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Text('Nobody is live yet. Start a Radio, Making Room or Dumb Charades room.', style: TextStyle(color: Colors.black45))),
        for (final r in rooms)
          Card(
            margin: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            child: ListTile(
              leading: Avatar('${(r['host'] as Map)['avatar']}', size: 52, online: true),
              title: Text('${r['title']}', style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Text('${r['type']} · ${r['language']} · ${(r['host'] as Map)['name']}\n${r['speakers']} on air · ${r['listeners']} listening'),
              isThreeLine: true,
              trailing: FilledButton(onPressed: () => context.push('/room/${r['id']}'), child: const Text('Join')),
            ),
          ),
      ]),
    );
  }

  Future<void> _create(BuildContext context, WidgetRef ref) async {
    final cfg = await ref.read(configProvider.future);
    if (!context.mounted) return;
    final title = TextEditingController();
    String type = 'radio';
    String lang = 'Hindi';
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (c) => StatefulBuilder(
        builder: (c, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.of(c).viewInsets.bottom + 16),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            DropdownButtonFormField<String>(initialValue: type, items: const [DropdownMenuItem(value: 'radio', child: Text('Radio')), DropdownMenuItem(value: 'making', child: Text('Making Room')), DropdownMenuItem(value: 'damshara', child: Text('Dumb Charades'))], onChanged: (v) => set(() => type = v!)),
            const SizedBox(height: 8),
            TextField(controller: title, decoration: const InputDecoration(labelText: 'Title', border: OutlineInputBorder())),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(initialValue: lang, items: [for (final l in (cfg['languages'] as List).cast<String>()) DropdownMenuItem(value: l, child: Text(l))], onChanged: (v) => set(() => lang = v!)),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () async {
                try {
                  final r = await Api.i.post('/rooms', {'type': type, 'title': title.text, 'language': lang}) as Map;
                  if (c.mounted) Navigator.pop(c);
                  ref.invalidate(roomsProvider);
                  if (context.mounted) context.push('/room/${r['id']}');
                } on ApiError catch (e) {
                  if (c.mounted) toast(c, e.message);
                }
              },
              style: FilledButton.styleFrom(backgroundColor: kPink, minimumSize: const Size.fromHeight(48)),
              child: const Text('Go live'),
            ),
          ]),
        ),
      ),
    );
  }
}

class RoomScreen extends ConsumerStatefulWidget {
  const RoomScreen({super.key, required this.roomId});
  final String roomId;
  @override
  ConsumerState<RoomScreen> createState() => _RoomState();
}

class _RoomState extends ConsumerState<RoomScreen> {
  Map<String, dynamic> room = {};
  final input = TextEditingController();
  Timer? timer;
  MediaSession? media;
  String? scores;

  Future<void> refresh() async {
    try {
      final r = Map<String, dynamic>.from(await Api.i.get('/rooms/${widget.roomId}') as Map);
      if (mounted) setState(() => room = r);
    } catch (_) {}
  }

  @override
  void initState() {
    super.initState();
    () async {
      try {
        await Api.i.post('/rooms/${widget.roomId}/join');
        media = await MediaSession.join(widget.roomId, video: false);
      } catch (_) {}
      await refresh();
    }();
    timer = Timer.periodic(const Duration(seconds: 2), (_) => refresh());
  }

  @override
  void dispose() {
    timer?.cancel();
    media?.close();
    super.dispose();
  }

  Future<void> act(Future<dynamic> Function() f) async {
    try {
      await f();
      await refresh();
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(meProvider).value ?? {};
    final host = room['host'] == me['id'];
    final id = widget.roomId;
    final chat = ((room['chat'] ?? []) as List).cast<Map>();
    final queue = ((room['queue'] ?? []) as List).cast<String>();
    final speakers = ((room['speakers'] ?? []) as List).cast<String>();
    return Scaffold(
      appBar: AppBar(title: Text('${room['title'] ?? 'Room'}'), actions: [if (host) TextButton(onPressed: () async {
        final s = await Api.i.post('/rooms/$id/end') as Map;
        if (!context.mounted) return;
        await showDialog<void>(context: context, builder: (c) => AlertDialog(title: const Text('Room summary'), content: Text('${s['durationMin']} min, peak ${s['peak']}, earned ${s['giftsEarned']} diamonds'), actions: [TextButton(onPressed: () => Navigator.pop(c), child: const Text('OK'))]));
        if (context.mounted) context.pop();
      }, child: const Text('End'))]),
      body: Column(children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Wrap(spacing: 8, runSpacing: 6, children: [
            Chip(label: Text('${room['type']} · ${room['language']}')),
            Chip(avatar: const Icon(Icons.mic, size: 16), label: Text('${speakers.length} on air')),
            Chip(label: Text('${((room['listeners'] ?? []) as List).length} listening')),
            Chip(label: Text(media == null || media!.mock ? 'audio: demo mode' : 'audio: live')),
          ]),
        ),
        Wrap(spacing: 6, children: [
          if (!host) OutlinedButton(onPressed: () => act(() => Api.i.post('/rooms/$id/speak-request')), child: const Text('Request to speak')),
          OutlinedButton(onPressed: () => act(() => Api.i.post('/gifts/send', {'giftId': 'heart', 'to': room['host'], 'roomId': id})), child: const Text('Gift 💖')),
          if (host) OutlinedButton(onPressed: () => act(() => Api.i.post('/rooms/$id/icebreaker')), child: const Text('Icebreaker')),
          if (host && room['type'] == 'damshara') ...[
            OutlinedButton(onPressed: () => act(() => Api.i.post('/rooms/$id/game/start')), child: const Text('Start game')),
            OutlinedButton(onPressed: () => act(() async {
              final r = await Api.i.post('/rooms/$id/game/score', {'correct': true}) as Map;
              setState(() => scores = '${r['scores']}');
            }), child: const Text('Correct')),
            OutlinedButton(onPressed: () => act(() async {
              final r = await Api.i.post('/rooms/$id/game/score', {'correct': false}) as Map;
              setState(() => scores = '${r['scores']}');
            }), child: const Text('Pass')),
          ],
        ]),
        if (scores != null) Text('Scores $scores'),
        if (host) for (final u in queue) ListTile(dense: true, title: Text('Speak request: $u'), trailing: FilledButton(onPressed: () => act(() => Api.i.post('/rooms/$id/approve/$u')), child: const Text('Approve'))),
        const Divider(),
        Expanded(child: ListView(padding: const EdgeInsets.all(12), children: [for (final c in chat) Text.rich(TextSpan(children: [TextSpan(text: '${c['name']}  ', style: const TextStyle(fontWeight: FontWeight.w800)), TextSpan(text: '${c['text']}')]))])),
        Padding(
          padding: const EdgeInsets.all(8),
          child: Row(children: [
            Expanded(child: TextField(controller: input, decoration: const InputDecoration(hintText: 'Say something', border: OutlineInputBorder()))),
            IconButton(onPressed: () {
              final t = input.text;
              input.clear();
              act(() => Api.i.post('/rooms/$id/chat', {'text': t}));
            }, icon: const Icon(Icons.send)),
          ]),
        ),
      ]),
    );
  }
}
