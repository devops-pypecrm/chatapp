import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Backend base URL. Android emulator: --dart-define=API=http://10.0.2.2:3000
const apiBase = String.fromEnvironment('API', defaultValue: 'http://localhost:3000');
const devToken = String.fromEnvironment('DEV_TOKEN'); // screenshots/dev only

/// Absolute URL for a server-relative path such as /uploads/avatars/x.jpg.
String mediaUrl(String p) => p.startsWith('http') ? p : '$apiBase$p';

typedef Json = Map<String, dynamic>;

class Api {
  Api._();
  static final Api i = Api._();
  final _store = const FlutterSecureStorage();
  final token = ValueNotifier<String?>(null);
  late final Dio _dio = Dio(BaseOptions(baseUrl: '$apiBase/api', connectTimeout: const Duration(seconds: 8)))
    ..interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
      if (token.value != null) o.headers['authorization'] = 'Bearer ${token.value}';
      h.next(o);
    }));

  Future<void> load() async {
    token.value = devToken.isNotEmpty ? devToken : await _store.read(key: 'token');
  }

  Future<void> setToken(String? t) async {
    token.value = t;
    if (t == null) {
      await _store.delete(key: 'token');
    } else {
      await _store.write(key: 'token', value: t);
    }
  }

  Future<dynamic> _call(String m, String p, [Object? body]) async {
    try {
      final r = await _dio.request<dynamic>(p, data: body, options: Options(method: m));
      return r.data;
    } on DioException catch (e) {
      final d = e.response?.data;
      throw ApiError(d is Map && d['error'] != null ? '${d['error']}' : 'Network error');
    }
  }

  /// Raw image upload (photo). Server detects the real type; max 2 MB.
  Future<dynamic> upload(String p, List<int> bytes, String mime) async {
    try {
      final r = await _dio.post<dynamic>(p, data: Stream.fromIterable([bytes]), options: Options(contentType: mime, headers: {Headers.contentLengthHeader: bytes.length}));
      return r.data;
    } on DioException catch (e) {
      final d = e.response?.data;
      throw ApiError(d is Map && d['error'] != null ? '${d['error']}' : 'Upload failed');
    }
  }

  Future<dynamic> get(String p) => _call('GET', p);
  Future<dynamic> post(String p, [Object? b]) => _call('POST', p, b ?? {});
  Future<dynamic> patch(String p, Object b) => _call('PATCH', p, b);
  Future<dynamic> del(String p) => _call('DELETE', p);

  Uri wsUri() {
    final u = Uri.parse(apiBase);
    return Uri(scheme: u.scheme == 'https' ? 'wss' : 'ws', host: u.host, port: u.port, path: '/ws', queryParameters: {'token': token.value ?? ''});
  }
}

class ApiError implements Exception {
  ApiError(this.message);
  final String message;
  @override
  String toString() => message;
}
