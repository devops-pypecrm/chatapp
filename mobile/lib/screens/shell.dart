import 'dart:async';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/state.dart';

/// Bottom tab bar + global listener: when a match arrives anywhere, open the call screen.
class MainShell extends StatefulWidget {
  const MainShell({super.key, required this.shell});
  final StatefulNavigationShell shell;
  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  StreamSubscription<Map<String, dynamic>>? _sub;
  @override
  void initState() {
    super.initState();
    Realtime.i.connect();
    _sub = Realtime.i.events.stream.listen((m) {
      if (!mounted) return;
      if (m['t'] == 'matched') context.push('/call', extra: m);
      if (m['t'] == 'queued') ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Searching for a match...')));
      if (m['t'] == 'error') {
        final coins = m['code'] == 'coins';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(coins ? 'Not enough coins (need ${m['need']})' : '${m['error']}'), action: coins ? SnackBarAction(label: 'Buy coins', onPressed: () => context.push('/coins')) : null));
      }
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.shell;
    return Scaffold(
      body: SafeArea(top: s.currentIndex != 1, bottom: false, child: s),
      bottomNavigationBar: NavigationBar(
        selectedIndex: s.currentIndex,
        onDestinationSelected: (i) => s.goBranch(i, initialLocation: i == s.currentIndex),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home, color: Colors.white), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.call_outlined), selectedIcon: Icon(Icons.call, color: Colors.white), label: 'Connect'),
          NavigationDestination(icon: Icon(Icons.favorite_border), selectedIcon: Icon(Icons.favorite, color: Colors.white), label: 'Making'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble, color: Colors.white), label: 'Chat'),
          NavigationDestination(icon: Icon(Icons.history), selectedIcon: Icon(Icons.history, color: Colors.white), label: 'Recents'),
        ],
      ),
    );
  }
}
