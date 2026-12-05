import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/api.dart';
import 'core/theme.dart';
import 'router.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Api.i.load();
  runApp(const ProviderScope(child: BaatchitApp()));
}

class BaatchitApp extends StatelessWidget {
  const BaatchitApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp.router(
        title: 'Baatchit',
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        routerConfig: buildRouter(),
      );
}
