import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

class ChatsScreen extends ConsumerStatefulWidget {
  const ChatsScreen({super.key});
  @override
  ConsumerState<ChatsScreen> createState() => _ChatsState();
}

class _ChatsState extends ConsumerState<ChatsScreen> {
  String filter = 'All';
  @override
  Widget build(BuildContext context) {
    final chats = (ref.watch(chatsProvider).value ?? []).where((c) => filter == 'All' || (filter == 'Sent' ? c['mine'] == true : c['mine'] != true)).toList();
    final online = ref.watch(onlineProvider).value ?? [];
    return DefaultTabController(
      length: 2,
      child: Column(children: [
        const TabHeader(),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(children: [
            const Text('Chats', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w900)),
            const Spacer(),
            OutlinedButton.icon(
              onPressed: () => context.go('/connect'),
              icon: const Icon(Icons.search),
              label: const Text('Find friends', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
              style: OutlinedButton.styleFrom(foregroundColor: kInk, backgroundColor: const Color(0xFFFFE0EC), side: const BorderSide(color: Color(0xFFE5265E), width: 2), shape: const StadiumBorder(), padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10)),
            ),
          ]),
        ),
        const TabBar(isScrollable: true, tabAlignment: TabAlignment.start, labelColor: kInk, indicatorColor: kPink, labelStyle: TextStyle(fontSize: 20, fontWeight: FontWeight.w800), tabs: [Tab(text: 'Chat'), Tab(text: 'Available')]),
        Expanded(
          child: TabBarView(children: [
            Column(children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
                child: Row(children: [for (final f in ['All', 'Your turn', 'Sent']) Padding(padding: const EdgeInsets.only(right: 8), child: ChoiceChip(label: Text(f), selected: filter == f, selectedColor: kPink, labelStyle: TextStyle(color: filter == f ? Colors.white : Colors.black54, fontWeight: FontWeight.w700), onSelected: (_) => setState(() => filter = f)))]),
              ),
              Expanded(
                child: chats.isEmpty
                    ? const Center(child: Text('No chats yet. Meet someone in Connect, then chat.', style: TextStyle(color: Colors.black45)))
                    : ListView.builder(
                        itemCount: chats.length,
                        itemBuilder: (c, i) {
                          final x = chats[i];
                          final p = x['peer'] as Map;
                          return ListTile(
                            onTap: () => context.push('/chat/${p['id']}'),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                            leading: Avatar('${p['avatar']}', size: 60),
                            title: Text('${p['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 20)),
                            subtitle: Text('${x['mine'] == true ? 'You: ' : ''}${x['last']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16)),
                            trailing: Text(DateFormat('dd/MM/yy').format(DateTime.fromMillisecondsSinceEpoch(x['ts'] as int)), style: const TextStyle(color: Colors.black45)),
                          );
                        },
                      ),
              ),
            ]),
            ListView(children: [
              for (final u in online)
                ListTile(
                  leading: Avatar('${u['avatar']}', size: 52, online: true),
                  title: Text('${u['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  subtitle: Text('${langLabel[u['language']] ?? u['language']}'),
                  trailing: FilledButton(onPressed: () => u['demo'] == true ? toast(context, 'Demo persona') : context.push('/chat/${u['id']}'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFFFE6EE), foregroundColor: const Color(0xFFE5265E), shape: const StadiumBorder()), child: const Text('Chat')),
                ),
            ]),
          ]),
        ),
      ]),
    );
  }
}

class ChatThreadScreen extends ConsumerStatefulWidget {
  const ChatThreadScreen({super.key, required this.peerId});
  final String peerId;
  @override
  ConsumerState<ChatThreadScreen> createState() => _ThreadState();
}

class _ThreadState extends ConsumerState<ChatThreadScreen> {
  final input = TextEditingController();
  final scroll = ScrollController();
  StreamSubscription<Map<String, dynamic>>? sub;
  final started = DateTime.now();
  Timer? tick;
  @override
  void initState() {
    super.initState();
    sub = Realtime.i.events.stream.listen((m) {
      if (m['t'] == 'dm') ref.invalidate(chatHistoryProvider(widget.peerId));
      if (m['t'] == 'error' && mounted) toast(context, '${m['error']}');
    });
    tick = Timer.periodic(const Duration(seconds: 1), (_) => mounted ? setState(() {}) : null);
  }

  @override
  void dispose() {
    sub?.cancel();
    tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(meProvider).value ?? {};
    final peer = ref.watch(userProvider(widget.peerId)).value ?? {};
    final msgs = ref.watch(chatHistoryProvider(widget.peerId)).value ?? [];
    final friends = (ref.watch(friendsProvider).value ?? []).any((f) => f['id'] == widget.peerId);
    final el = DateTime.now().difference(started);
    String p(int n) => n.toString().padLeft(2, '0');
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: GestureDetector(
          onTap: () => context.push('/user/${widget.peerId}'),
          child: Row(children: [
            Avatar('${peer['avatar'] ?? '🙂'}', size: 42, online: true),
            const SizedBox(width: 10),
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${peer['name'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
              const Text('active now', style: TextStyle(color: Color(0xFF16A05A), fontSize: 13)),
            ]),
          ]),
        ),
        actions: [
          if (!friends) Container(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8), decoration: BoxDecoration(color: const Color(0xFF211F5C), borderRadius: BorderRadius.circular(99)), child: Text('${p(el.inMinutes)}:${p(el.inSeconds % 60)}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
          const SizedBox(width: 8),
          const CoinPill(),
          const SizedBox(width: 8),
        ],
      ),
      body: Column(children: [
        Expanded(
          child: ListView(controller: scroll, padding: const EdgeInsets.all(14), children: [
            for (final m in msgs)
              Align(
                alignment: m['from'] == me['id'] ? Alignment.centerRight : Alignment.centerLeft,
                child: Container(
                  margin: const EdgeInsets.symmetric(vertical: 4),
                  padding: const EdgeInsets.fromLTRB(14, 10, 14, 6),
                  constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .75),
                  decoration: BoxDecoration(color: m['from'] == me['id'] ? const Color(0xFFDDF8C8) : const Color(0xFFF0F0F0), borderRadius: BorderRadius.circular(14)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Align(alignment: Alignment.centerLeft, child: Text('${m['text']}', style: const TextStyle(fontSize: 17))),
                    Text(DateFormat('hh:mm a').format(DateTime.fromMillisecondsSinceEpoch(m['ts'] as int)), style: const TextStyle(fontSize: 12, color: Colors.black38)),
                  ]),
                ),
              ),
          ]),
        ),
        if (!friends)
          Container(
            margin: const EdgeInsets.fromLTRB(14, 6, 14, 8),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFFFE6EE), borderRadius: BorderRadius.circular(16), border: Border.all(color: const Color(0xFFF4B0C6))),
            child: const Row(children: [
              CircleAvatar(backgroundColor: Colors.white, child: Icon(Icons.favorite, color: Color(0xFFD94C7C))),
              SizedBox(width: 10),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Chat free till you become friends', style: TextStyle(color: Color(0xFFB0185A), fontWeight: FontWeight.w800, fontSize: 16)),
                Text('4 replies to each other = friends', style: TextStyle(color: Color(0xFFB0185A))),
              ])),
            ]),
          )
        else
          const Padding(padding: EdgeInsets.all(8), child: Text('4 messages = 10 coins · 1 min voice note = 10 coins (shown, not billed yet)', style: TextStyle(color: Colors.black38, fontSize: 13))),
        Container(
          color: const Color(0xFFEAEAEA),
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
          child: SafeArea(
            top: false,
            child: Row(children: [
              Expanded(child: TextField(controller: input, onSubmitted: (_) => send(), decoration: InputDecoration(hintText: 'you can type here...', filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: BorderSide.none), contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14)))),
              const SizedBox(width: 8),
              CircleAvatar(radius: 26, backgroundColor: const Color(0xFF19B36B), child: IconButton(onPressed: send, icon: const Icon(Icons.send, color: Colors.white))),
            ]),
          ),
        ),
      ]),
    );
  }

  void send() {
    final t = input.text.trim();
    if (t.isEmpty) return;
    Realtime.i.send({'t': 'dm', 'to': widget.peerId, 'text': t});
    input.clear();
  }
}
