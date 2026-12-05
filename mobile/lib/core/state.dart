import 'dart:async';
import 'dart:convert';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'api.dart';

Future<Json> _obj(String p) async => Map<String, dynamic>.from(await Api.i.get(p) as Map);
Future<List<Json>> _list(String p) async => (await Api.i.get(p) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();

final configProvider = FutureProvider<Json>((ref) => _obj('/config'));
final meProvider = FutureProvider<Json>((ref) => _obj('/me'));
final onlineProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/online'));
final recentsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/recents'));
final chatsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/chats'));
final friendsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/friends'));
final roomsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/rooms'));
final makingRoomsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/making/rooms'));
final makingMeProvider = FutureProvider.autoDispose<Json>((ref) => _obj('/making/me'));
final hostEarningsProvider = FutureProvider.autoDispose<Json>((ref) => _obj('/host/earnings'));
final creatorsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/creators'));
final walletProvider = FutureProvider.autoDispose<Json>((ref) => _obj('/wallet'));
final payoutsProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/payouts'));
final dailyProvider = FutureProvider.autoDispose<Json>((ref) => _obj('/daily'));
final blocksProvider = FutureProvider.autoDispose<List<Json>>((ref) => _list('/blocks'));
final userProvider = FutureProvider.autoDispose.family<Json, String>((ref, id) => _obj('/users/$id'));
final chatHistoryProvider = FutureProvider.autoDispose.family<List<Json>, String>((ref, id) => _list('/chats/$id'));

/// Real-time socket: matchmaking, friend DMs, call signaling. One connection per login.
class Realtime {
  Realtime._();
  static final Realtime i = Realtime._();
  WebSocketChannel? _ch;
  final events = StreamController<Json>.broadcast();

  void connect() {
    if (_ch != null || Api.i.token.value == null) return;
    _ch = WebSocketChannel.connect(Api.i.wsUri());
    _ch!.stream.listen((raw) {
      try {
        events.add(Map<String, dynamic>.from(jsonDecode(raw as String) as Map));
      } catch (_) {}
    }, onDone: () => _ch = null, onError: (_) => _ch = null);
  }

  void send(Json m) {
    connect();
    _ch?.sink.add(jsonEncode(m));
  }

  void close() {
    _ch?.sink.close();
    _ch = null;
  }
}
