import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'core/api.dart';
import 'core/state.dart';
import 'screens/auth.dart';
import 'screens/shell.dart';
import 'screens/home.dart';
import 'screens/connect.dart';
import 'screens/live.dart';
import 'screens/making.dart';
import 'screens/edit_profile.dart';
import 'screens/chats.dart';
import 'screens/recents.dart';
import 'screens/profile.dart';
import 'screens/wallet.dart';
import 'screens/call.dart';
import 'screens/misc.dart';

GoRouter buildRouter() => GoRouter(
      initialLocation: '/home',
      refreshListenable: Api.i.token,
      redirect: (context, state) {
        final loggedIn = Api.i.token.value != null;
        final onAuth = state.matchedLocation == '/login';
        final legal = state.matchedLocation.startsWith('/legal');
        if (!loggedIn && !onAuth && !legal) return '/login';
        if (loggedIn && onAuth) return '/home';
        if (loggedIn) Realtime.i.connect();
        return null;
      },
      routes: [
        GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
        GoRoute(path: '/setup', builder: (_, __) => const SetupScreen()),
        StatefulShellRoute.indexedStack(
          builder: (c, s, shell) => MainShell(shell: shell),
          branches: [
            StatefulShellBranch(routes: [GoRoute(path: '/home', builder: (_, __) => const HomeScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/connect', builder: (_, __) => const ConnectScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/making', builder: (_, __) => const MakingScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/chats', builder: (_, __) => const ChatsScreen())]),
            StatefulShellBranch(routes: [GoRoute(path: '/recents', builder: (_, __) => const RecentsScreen())]),
          ],
        ),
        GoRoute(path: '/live', builder: (_, __) => const LivePage()),
        GoRoute(path: '/making/room/:id', builder: (_, s) => MakingRoomScreen(roomId: s.pathParameters['id']!)),
        GoRoute(path: '/making/apply', builder: (_, __) => const RjApplyScreen()),
        GoRoute(path: '/profile/edit', builder: (_, __) => const EditProfileScreen()),
        GoRoute(path: '/me', builder: (_, __) => const ProfileScreen()),
        GoRoute(path: '/user/:id', builder: (_, s) => UserScreen(id: s.pathParameters['id']!)),
        GoRoute(path: '/chat/:id', builder: (_, s) => ChatThreadScreen(peerId: s.pathParameters['id']!)),
        GoRoute(path: '/coins', builder: (_, __) => const CoinStoreScreen()),
        GoRoute(path: '/gifts', builder: (_, __) => const MyGiftsScreen()),
        GoRoute(path: '/transactions', builder: (_, __) => const TransactionsScreen()),
        GoRoute(path: '/call', builder: (_, s) => CallScreen(match: s.extra! as Map<String, dynamic>)),
        GoRoute(path: '/room/:id', builder: (_, s) => RoomScreen(roomId: s.pathParameters['id']!)),
        GoRoute(path: '/celeb', builder: (_, __) => const CelebScreen()),
        GoRoute(path: '/ai', builder: (_, __) => const AiScreen()),
        GoRoute(path: '/blocked', builder: (_, __) => const BlockedScreen()),
        GoRoute(path: '/legal/:k', builder: (_, s) => LegalScreen(kind: s.pathParameters['k']!)),
      ],
      errorBuilder: (_, s) => Scaffold(body: Center(child: Text('Not found: ${s.uri}'))),
    );
