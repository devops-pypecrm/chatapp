import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

class RecentsScreen extends ConsumerWidget {
  const RecentsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final rs = ref.watch(recentsProvider).value ?? [];
    return DefaultTabController(
      length: 2,
      child: Column(children: [
        Row(children: [
          const Expanded(child: TabBar(labelColor: kInk, indicatorColor: Color(0xFF1C2BD0), labelStyle: TextStyle(fontSize: 18, fontWeight: FontWeight.w700), tabs: [Tab(text: 'All'), Tab(text: 'Missed')])),
          Padding(padding: const EdgeInsets.all(8), child: FilledButton.tonalIcon(onPressed: () => context.go('/connect'), icon: const Icon(Icons.shuffle, size: 18), label: const Text('Random'))),
        ]),
        Expanded(
          child: TabBarView(children: [
            rs.isEmpty
                ? const Center(child: Text('No calls yet. Tap Connect to meet someone.', style: TextStyle(color: Colors.black45)))
                : ListView.separated(
                    itemCount: rs.length,
                    separatorBuilder: (_, __) => const Divider(height: 1, indent: 90),
                    itemBuilder: (c, i) {
                      final r = rs[i];
                      final p = r['peer'] as Map?;
                      return ListTile(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                        leading: Avatar('${p?['avatar'] ?? '🙂'}', size: 56),
                        title: Text('${p?['name'] ?? 'User'}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                        subtitle: Text('${langLabel[r['language']] ?? r['language']} · ${r['mode']} · ${DateFormat('d MMM').format(DateTime.fromMillisecondsSinceEpoch(r['ts'] as int))}'),
                        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                          IconButton(onPressed: p == null ? null : () => context.push('/user/${p['id']}'), icon: const Icon(Icons.add_circle_outline, color: Color(0xFF1C6BE0))),
                          FilledButton(onPressed: p == null ? null : () => context.push('/chat/${p['id']}'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF19A8D8), shape: const StadiumBorder()), child: const Text('Chat')),
                        ]),
                      );
                    },
                  ),
            const Center(child: Text('No missed calls.', style: TextStyle(color: Colors.black45))),
          ]),
        ),
      ]),
    );
  }
}
