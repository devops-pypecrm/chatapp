import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import '../core/api.dart';
import '../core/state.dart';
import '../core/theme.dart';
import '../core/widgets.dart';

const _emojis = ['🙂', '😎', '🦁', '🐯', '🦄', '🎧', '🏏', '🧑‍🚀', '🌻', '🦊', '🐼', '🎸'];

/// Edit profile: photo (gallery or camera) or emoji avatar, private real name, nickname (one change), gender, languages, bio.
class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});
  @override
  ConsumerState<EditProfileScreen> createState() => _EditState();
}

class _EditState extends ConsumerState<EditProfileScreen> {
  final real = TextEditingController(), nick = TextEditingController(), bio = TextEditingController();
  String emoji = '🙂';
  String? photo, gender;
  final langs = <String>{};
  bool loaded = false, saving = false, uploading = false;
  int changesLeft = 1;
  String? err;

  void _fill(Json me) {
    if (loaded) return;
    loaded = true;
    real.text = '${me['realName'] ?? ''}';
    nick.text = '${me['name'] ?? ''}';
    bio.text = '${me['bio'] ?? ''}';
    emoji = '${me['emoji'] ?? '🙂'}';
    photo = me['photo'] as String?;
    gender = me['gender'] as String?;
    langs.addAll(((me['languages'] ?? []) as List).cast<String>());
    changesLeft = (me['nameChangesLeft'] ?? 1) as int;
  }

  Future<void> _pick(ImageSource src) async {
    try {
      final x = await ImagePicker().pickImage(source: src, maxWidth: 1024, maxHeight: 1024, imageQuality: 85);
      if (x == null) return;
      final bytes = await x.readAsBytes();
      if (bytes.length > 2 * 1024 * 1024) return setState(() => err = 'Photo is over 2 MB');
      setState(() {
        uploading = true;
        err = null;
      });
      final r = Map<String, dynamic>.from(await Api.i.upload('/me/photo', bytes, x.mimeType ?? 'image/jpeg') as Map);
      setState(() => photo = r['photo'] as String?);
      ref.invalidate(meProvider);
    } on ApiError catch (e) {
      setState(() => err = e.message);
    } catch (_) {
      setState(() => err = 'Could not open the photo picker');
    } finally {
      if (mounted) setState(() => uploading = false);
    }
  }

  Future<void> _removePhoto() async {
    try {
      await Api.i.del('/me/photo');
      setState(() => photo = null);
      ref.invalidate(meProvider);
    } on ApiError catch (e) {
      setState(() => err = e.message);
    }
  }

  void _photoSheet() => showModalBottomSheet<void>(
        context: context,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
        builder: (c) => SafeArea(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            ListTile(leading: const Icon(Icons.photo_library_rounded, color: kPurple), title: const Text('Choose from gallery'), onTap: () { Navigator.pop(c); _pick(ImageSource.gallery); }),
            ListTile(leading: const Icon(Icons.photo_camera_rounded, color: kPink), title: const Text('Take a photo'), onTap: () { Navigator.pop(c); _pick(ImageSource.camera); }),
            if (photo != null) ListTile(leading: const Icon(Icons.delete_outline, color: Colors.red), title: const Text('Remove photo'), onTap: () { Navigator.pop(c); _removePhoto(); }),
          ]),
        ),
      );

  Future<void> _save() async {
    setState(() {
      saving = true;
      err = null;
    });
    try {
      await Api.i.patch('/me', {'name': nick.text.trim(), 'realName': real.text.trim(), 'bio': bio.text.trim(), 'avatar': emoji, if (gender != null) 'gender': gender, 'languages': langs.toList()});
      ref.invalidate(meProvider);
      if (mounted) context.pop();
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  InputDecoration _dec(String hint, {Widget? suffix}) => InputDecoration(hintText: hint, suffixIcon: suffix, filled: true, fillColor: const Color(0xFFF6F3FF), border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none), contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16));
  Widget _label(String t, {String? hint}) => Padding(padding: const EdgeInsets.only(top: 18, bottom: 6), child: Row(children: [Text(t, style: const TextStyle(color: kPurple, fontWeight: FontWeight.w800, fontSize: 15)), if (hint != null) ...[const SizedBox(width: 8), Text(hint, style: const TextStyle(color: Colors.black38, fontSize: 12))]]));

  @override
  Widget build(BuildContext context) {
    final me = ref.watch(meProvider).value;
    if (me != null) _fill(me);
    final langsAll = ((ref.watch(configProvider).value?['languages'] ?? []) as List).cast<String>();
    return Scaffold(
      body: me == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(padding: EdgeInsets.zero, children: [
              Container(
                padding: EdgeInsets.fromLTRB(8, MediaQuery.of(context).padding.top + 4, 8, 28),
                decoration: const BoxDecoration(gradient: LinearGradient(colors: [Color(0xFF8E5BFF), Color(0xFFFF2D8F)], begin: Alignment.topLeft, end: Alignment.bottomRight), borderRadius: BorderRadius.vertical(bottom: Radius.circular(36))),
                child: Column(children: [
                  Row(children: [IconButton(onPressed: () => context.pop(), icon: const Icon(Icons.arrow_back, color: Colors.white)), const Spacer()]),
                  const Text('Edit your profile', style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w900)),
                  const SizedBox(height: 16),
                  GestureDetector(
                    onTap: uploading ? null : _photoSheet,
                    child: Stack(clipBehavior: Clip.none, children: [
                      Container(padding: const EdgeInsets.all(4), decoration: const BoxDecoration(color: Colors.white, shape: BoxShape.circle), child: uploading ? const SizedBox(width: 120, height: 120, child: Center(child: CircularProgressIndicator())) : Avatar(photo ?? emoji, size: 120)),
                      Positioned(right: 0, bottom: 2, child: CircleAvatar(radius: 20, backgroundColor: kInk, child: const Icon(Icons.photo_camera_rounded, color: Colors.white, size: 20))),
                    ]),
                  ),
                  const SizedBox(height: 10),
                  TextButton(onPressed: uploading ? null : _photoSheet, child: Text(photo == null ? 'Upload a photo' : 'Change photo', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16))),
                ]),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 30),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  _label('Or pick an avatar', hint: photo != null ? 'your photo shows first' : null),
                  Wrap(spacing: 10, runSpacing: 10, children: [for (final e in _emojis) GestureDetector(onTap: () => setState(() => emoji = e), child: Container(padding: const EdgeInsets.all(3), decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: emoji == e ? kPink : Colors.transparent, width: 3)), child: Avatar(e, size: 48)))]),
                  _label('Real name', hint: 'private'),
                  TextField(controller: real, maxLength: 60, decoration: _dec('Your name', suffix: const Icon(Icons.lock_rounded, color: kPurple)).copyWith(counterText: '')),
                  const Padding(padding: EdgeInsets.only(top: 6, left: 4), child: Text('We promise to never share your real name with anyone.', style: TextStyle(color: Colors.black38, fontSize: 13))),
                  _label('Nick name', hint: changesLeft > 0 ? 'you can change this ${changesLeft == 1 ? 'only once' : '$changesLeft times'} after saving' : 'locked'),
                  TextField(controller: nick, maxLength: 24, enabled: changesLeft > 0 || nick.text.isEmpty, decoration: _dec('Shown to everyone').copyWith(counterText: '')),
                  _label('I am'),
                  Wrap(spacing: 8, children: [for (final g in const ['male', 'female', 'other']) ChoiceChip(label: Text(g), selected: gender == g, selectedColor: const Color(0xFFE5D9FF), onSelected: (_) => setState(() => gender = g))]),
                  _label('Languages', hint: 'max 3'),
                  Wrap(spacing: 8, runSpacing: 4, children: [for (final l in langsAll) FilterChip(label: Text(l), selected: langs.contains(l), selectedColor: const Color(0xFFE5D9FF), onSelected: (v) => setState(() { if (v && langs.length < 3) langs.add(l); if (!v) langs.remove(l); }))]),
                  _label('About you'),
                  TextField(controller: bio, maxLength: 160, maxLines: 3, decoration: _dec('A line about you')),
                  if (err != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(err!, style: const TextStyle(color: Colors.red, fontWeight: FontWeight.w600))),
                  const SizedBox(height: 20),
                  Row(children: [
                    Expanded(child: FilledButton(onPressed: () => context.pop(), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFEDEDF0), foregroundColor: kInk, minimumSize: const Size.fromHeight(54), shape: const StadiumBorder()), child: const Text('Cancel', style: TextStyle(fontSize: 17)))),
                    const SizedBox(width: 12),
                    Expanded(child: FilledButton(onPressed: saving ? null : _save, style: FilledButton.styleFrom(backgroundColor: kInk, minimumSize: const Size.fromHeight(54), shape: const StadiumBorder()), child: Text(saving ? 'Saving...' : 'Save', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)))),
                  ]),
                ]),
              ),
            ]),
    );
  }
}
