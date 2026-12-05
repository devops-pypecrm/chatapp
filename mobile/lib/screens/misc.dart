import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/widgets.dart';

class CelebScreen extends ConsumerWidget {
  const CelebScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cs = ref.watch(creatorsProvider).value ?? [];
    return Scaffold(
      appBar: AppBar(title: const Text('Celeb Connect'), actions: [TextButton(onPressed: () async {
        await Api.i.post('/creators/apply', {'coinsPerMin': 20});
        ref.invalidate(creatorsProvider);
      }, child: const Text('Become a creator'))]),
      body: cs.isEmpty ? const Center(child: Text('No creators yet')) : ListView(children: [
        for (final c in cs)
          ListTile(
            leading: const Avatar('⭐', size: 50),
            title: Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
            subtitle: Text('${((c['languages'] ?? []) as List).join(', ')} · ${c['coinsPerMin']} coins/min'),
            trailing: FilledButton(onPressed: () async {
              try {
                await Api.i.post('/bookings', {'creatorId': c['userId'], 'minutes': 10, 'slot': DateTime.now().add(const Duration(days: 1)).toIso8601String()});
                ref.invalidate(meProvider);
                if (context.mounted) toast(context, 'Booked 10 min');
              } on ApiError catch (e) {
                if (context.mounted) toast(context, e.message);
              }
            }, child: const Text('Book 10 min')),
          ),
      ]),
    );
  }
}

class AiScreen extends StatefulWidget {
  const AiScreen({super.key});
  @override
  State<AiScreen> createState() => _AiState();
}

class _AiState extends State<AiScreen> {
  final input = TextEditingController();
  final log = <String>[];
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Row(children: [Text('AI companion '), Chip(label: Text('AI'))])),
        body: Column(children: [
          const Padding(padding: EdgeInsets.all(8), child: Text('Demo replies. Connect a real model in the backend (src/ai.js).', style: TextStyle(color: Colors.black45, fontSize: 12))),
          Expanded(child: ListView(padding: const EdgeInsets.all(12), children: [for (final l in log) Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Text(l))])),
          Padding(padding: const EdgeInsets.all(8), child: Row(children: [
            Expanded(child: TextField(controller: input, decoration: const InputDecoration(border: OutlineInputBorder()))),
            IconButton(onPressed: () async {
              final t = input.text;
              input.clear();
              try {
                final r = await Api.i.post('/ai/chat', {'text': t}) as Map;
                setState(() => log.addAll(['You: $t', 'AI: ${r['reply']}']));
              } on ApiError catch (e) {
                if (mounted) toast(context, e.message);
              }
            }, icon: const Icon(Icons.send)),
          ])),
        ]),
      );
}

class BlockedScreen extends ConsumerWidget {
  const BlockedScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final b = ref.watch(blocksProvider).value ?? [];
    return Scaffold(appBar: AppBar(title: const Text('Blocked chats')), body: b.isEmpty ? const Center(child: Text('No blocked users')) : ListView(children: [for (final x in b) ListTile(title: Text('${x['b']}'))]));
  }
}

class LegalScreen extends StatelessWidget {
  const LegalScreen({super.key, required this.kind});
  final String kind;
  @override
  Widget build(BuildContext context) {
    const t = {
      'terms': 'Terms of Use (placeholder: needs legal review before launch).',
      'privacy': 'Privacy Policy. DPDP Act 2023 text goes here. Reported sessions keep short evidence clips for about 7 days.',
      'guidelines': 'Community Guidelines: no abuse, nudity, harassment, spam or minors. 3 strikes lead to suspension. Appeals via support.',
    };
    return Scaffold(appBar: AppBar(title: Text(kind)), body: Padding(padding: const EdgeInsets.all(20), child: Text(t[kind] ?? '', style: const TextStyle(fontSize: 17))));
  }
}
