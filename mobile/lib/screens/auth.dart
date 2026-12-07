import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_sign_in/google_sign_in.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

/// Web OAuth client ID from Google Cloud (Baatchit backend). Public, not a secret. Override with --dart-define=GOOGLE_CLIENT_ID=...
const kGoogleClientId = String.fromEnvironment('GOOGLE_CLIENT_ID', defaultValue: '724547992785-onqf4nlslusrgibba5pbb3oq4egoihba.apps.googleusercontent.com');
bool _googleReady = false;

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginState();
}

class _LoginState extends ConsumerState<LoginScreen> {
  final phone = TextEditingController(text: '+91');
  final otp = TextEditingController();
  DateTime? dob;
  bool agreed = false, sent = false, busy = false;
  String? hint;

  Future<void> run(Future<void> Function() f) async {
    setState(() => busy = true);
    try {
      await f();
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  /// Google Sign-In: get an ID token from Google, the backend checks it and returns our session token.
  Future<void> google() => run(() async {
        final gs = GoogleSignIn.instance;
        if (!_googleReady) {
          await gs.initialize(serverClientId: kGoogleClientId);
          _googleReady = true;
        }
        final GoogleSignInAccount acct;
        try {
          acct = await gs.authenticate();
        } on GoogleSignInException catch (e) {
          if (e.code != GoogleSignInExceptionCode.canceled && mounted) toast(context, 'Google sign-in failed');
          return;
        }
        final idToken = acct.authentication.idToken;
        if (idToken == null) {
          if (mounted) toast(context, 'Google sign-in failed');
          return;
        }
        final r = await Api.i.post('/auth/google', {'idToken': idToken, 'dob': dob?.toIso8601String().substring(0, 10)}) as Map;
        await Api.i.setToken(r['token'] as String);
        ref.invalidate(meProvider);
        if (mounted) context.go(r['isNew'] == true ? '/setup' : '/home');
      });

  @override
  Widget build(BuildContext context) {
    final phoneLogin = ref.watch(configProvider).value?['phoneLogin'] == true;
    return Scaffold(
      backgroundColor: kPink,
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(20), children: [
          const SizedBox(height: 30),
          const Text('Baatchit', style: TextStyle(color: Colors.white, fontSize: 40, fontWeight: FontWeight.w900)),
          const Text('Talk in your language. 18+ only.', style: TextStyle(color: Colors.white70, fontSize: 16)),
          const SizedBox(height: 24),
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Sign in', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () async {
                    final d = await showDatePicker(context: context, initialDate: DateTime(2000), firstDate: DateTime(1940), lastDate: DateTime.now());
                    if (d != null) setState(() => dob = d);
                  },
                  icon: const Icon(Icons.cake_outlined),
                  label: Text(dob == null ? 'Date of birth (must be 18+)' : dob!.toIso8601String().substring(0, 10)),
                ),
                CheckboxListTile(
                  value: agreed,
                  onChanged: (v) => setState(() => agreed = v ?? false),
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  title: Wrap(children: [
                    const Text('I accept '),
                    GestureDetector(onTap: () => context.push('/legal/terms'), child: const Text('Terms', style: TextStyle(color: kPurple))),
                    const Text(', '),
                    GestureDetector(onTap: () => context.push('/legal/privacy'), child: const Text('Privacy', style: TextStyle(color: kPurple))),
                    const Text(' and '),
                    GestureDetector(onTap: () => context.push('/legal/guidelines'), child: const Text('Guidelines', style: TextStyle(color: kPurple))),
                  ]),
                ),
                const Text('Date of birth is needed only the first time.', style: TextStyle(color: Colors.black54, fontSize: 12)),
                const SizedBox(height: 8),
                FilledButton.icon(
                  onPressed: busy || !agreed ? null : google,
                  icon: const Icon(Icons.account_circle_outlined),
                  label: const Text('Continue with Google'),
                  style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: Colors.black87, side: const BorderSide(color: Colors.black26), minimumSize: const Size.fromHeight(48)),
                ),
                if (phoneLogin) ...[
                  const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('or use your phone number', textAlign: TextAlign.center)),
                  TextField(controller: phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone number', border: OutlineInputBorder())),
                  const SizedBox(height: 10),
                  if (!sent)
                  FilledButton(
                    onPressed: busy || !agreed ? null : () => run(() async {
                      final r = await Api.i.post('/auth/otp', {'phone': phone.text.trim()}) as Map;
                      setState(() {
                        sent = true;
                        hint = r['demoHint'] as String?;
                      });
                    }),
                    style: FilledButton.styleFrom(backgroundColor: kPink, minimumSize: const Size.fromHeight(48)),
                    child: const Text('Send OTP'),
                  )
                else ...[
                  TextField(controller: otp, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: 'OTP', helperText: hint, border: const OutlineInputBorder())),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: busy ? null : () => run(() async {
                      final r = await Api.i.post('/auth/verify', {'phone': phone.text.trim(), 'otp': otp.text.trim(), 'dob': dob?.toIso8601String().substring(0, 10)}) as Map;
                      await Api.i.setToken(r['token'] as String);
                      ref.invalidate(meProvider);
                      if (mounted) context.go(r['isNew'] == true ? '/setup' : '/home');
                    }),
                    style: FilledButton.styleFrom(backgroundColor: kPink, minimumSize: const Size.fromHeight(48)),
                    child: const Text('Verify and continue'),
                  ),
                ],
                ],
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

class SetupScreen extends ConsumerStatefulWidget {
  const SetupScreen({super.key});
  @override
  ConsumerState<SetupScreen> createState() => _SetupState();
}

class _SetupState extends ConsumerState<SetupScreen> {
  final name = TextEditingController();
  final interests = TextEditingController();
  String avatar = '🙂';
  final langs = <String>{};
  String? gender;
  static const avatars = ['🙂', '😎', '🦁', '🐯', '🦄', '🎧', '🏏', '🧑‍🚀', '🌻'];

  @override
  Widget build(BuildContext context) {
    final cfg = ref.watch(configProvider).value;
    final all = ((cfg?['languages'] ?? []) as List).cast<String>();
    return Scaffold(
      appBar: AppBar(title: const Text('Set up your profile')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        TextField(controller: name, decoration: const InputDecoration(labelText: 'Display name', border: OutlineInputBorder())),
        const SizedBox(height: 14),
        const Text('Avatar', style: TextStyle(fontWeight: FontWeight.w700)),
        Wrap(spacing: 8, children: [for (final a in avatars) ChoiceChip(label: Text(a, style: const TextStyle(fontSize: 22)), selected: avatar == a, onSelected: (_) => setState(() => avatar = a))]),
        const SizedBox(height: 14),
        const Text('I am', style: TextStyle(fontWeight: FontWeight.w700)),
        Wrap(spacing: 8, children: [for (final g in const ['male', 'female', 'other']) ChoiceChip(label: Text(g), selected: gender == g, onSelected: (_) => setState(() => gender = g))]),
        const SizedBox(height: 14),
        const Text('Languages you speak (max 3)', style: TextStyle(fontWeight: FontWeight.w700)),
        Wrap(spacing: 8, children: [
          for (final l in all)
            FilterChip(
              label: Text(l),
              selected: langs.contains(l),
              onSelected: (v) => setState(() {
                if (v && langs.length < 3) langs.add(l);
                if (!v) langs.remove(l);
              }),
            ),
        ]),
        const SizedBox(height: 14),
        TextField(controller: interests, decoration: const InputDecoration(labelText: 'Interests, comma separated', border: OutlineInputBorder())),
        const SizedBox(height: 10),
        OutlinedButton(onPressed: () async {
          await Api.i.post('/me/verify-voice', {'sample': 'mock-recording'});
          if (mounted) toast(context, 'Voice verified (mock)');
        }, child: const Text('Verify my voice (mock)')),
        const SizedBox(height: 10),
        FilledButton(
          onPressed: () async {
            try {
              await Api.i.patch('/me', {'name': name.text.isEmpty ? 'New user' : name.text, 'avatar': avatar, if (gender != null) 'gender': gender, 'languages': langs.toList(), 'interests': interests.text.split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toList()});
              ref.invalidate(meProvider);
              if (mounted) context.go('/home');
            } on ApiError catch (e) {
              if (mounted) toast(context, e.message);
            }
          },
          style: FilledButton.styleFrom(backgroundColor: kPink, minimumSize: const Size.fromHeight(48)),
          child: const Text('Save'),
        ),
      ]),
    );
  }
}
