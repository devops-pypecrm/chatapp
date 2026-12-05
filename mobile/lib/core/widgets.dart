import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'state.dart';
import 'api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

const langLabel = {
  'Hindi': 'हिन्दी', 'Malayalam': 'മലയാളം', 'Kannada': 'ಕನ್ನಡ', 'Bengali': 'বাংলা', 'Tamil': 'தமிழ்', 'Telugu': 'తెలుగు',
  'Odia': 'ଓଡ଼ିଆ', 'Punjabi': 'ਪੰਜਾਬੀ', 'Marathi': 'मराठी', 'Gujarati': 'ગુજરાતી', 'Assamese': 'অসমীয়া',
  'Bhojpuri': 'भोजपुरी', 'Rajasthani': 'राजस्थानी', 'Haryanvi': 'हरियाणवी',
};

void toast(BuildContext c, String m) => ScaffoldMessenger.of(c).showSnackBar(SnackBar(content: Text(m), behavior: SnackBarBehavior.floating));

/// Own artwork: emoji on a gradient disc, with optional ring, status dot and language badge.
class Avatar extends StatelessWidget {
  const Avatar(this.emoji, {super.key, this.size = 70, this.ring = false, this.online = false, this.badge, this.modeIcon});
  final String emoji;
  final double size;
  final bool ring;
  final bool online;
  final String? badge;
  final IconData? modeIcon;
  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: Stack(clipBehavior: Clip.none, children: [
        Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: const LinearGradient(colors: [Color(0xFFFFD6EC), Color(0xFFC9B6FF)], begin: Alignment.topLeft, end: Alignment.bottomRight),
            border: ring ? Border.all(color: const Color(0xFFFFC36B), width: 4) : null,
            boxShadow: ring ? const [BoxShadow(color: Color(0x99FFB34D), blurRadius: 18)] : null,
          ),
          clipBehavior: Clip.antiAlias,
          child: (emoji.startsWith('/uploads/') || emoji.startsWith('http'))
              ? Image.network(mediaUrl(emoji), width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, __, ___) => Text('🙂', style: TextStyle(fontSize: size * .5)))
              : Text(emoji, style: TextStyle(fontSize: size * .5)),
        ),
        if (online) Positioned(right: 0, top: 0, child: Container(width: size * .2, height: size * .2, decoration: BoxDecoration(color: const Color(0xFF2DD36F), shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)))),
        if (modeIcon != null) Positioned(left: -4, top: -4, child: Container(width: 30, height: 30, decoration: BoxDecoration(color: const Color(0xFF19B36B), shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)), child: Icon(modeIcon, color: Colors.white, size: 16))),
        if (badge != null) Positioned(bottom: -10, left: 0, right: 0, child: Center(child: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10), boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 3)]), child: Text(langLabel[badge] ?? badge!, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF333333)))))),
      ]),
    );
  }
}

class CoinDot extends StatelessWidget {
  const CoinDot({super.key, this.size = 22});
  final double size;
  @override
  Widget build(BuildContext context) => Container(width: size, height: size, decoration: const BoxDecoration(shape: BoxShape.circle, gradient: RadialGradient(colors: [Color(0xFFFFE36A), Color(0xFFFFB400)])), child: Icon(Icons.favorite, size: size * .55, color: const Color(0xFFFFF3B0)));
}

class CoinPill extends ConsumerWidget {
  const CoinPill({super.key, this.plus = false});
  final bool plus;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(meProvider).value;
    return GestureDetector(
      onTap: () => context.push('/coins'),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99), border: Border.all(color: const Color(0xFFEDE6FA))),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          const CoinDot(),
          const SizedBox(width: 6),
          Text('${me?['coins'] ?? 0}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
          if (plus) ...[const SizedBox(width: 6), const Icon(Icons.add_circle, size: 20, color: Colors.black26)],
        ]),
      ),
    );
  }
}

/// White top bar used by main tabs: avatar + coin pill.
class TabHeader extends ConsumerWidget {
  const TabHeader({super.key, this.trailing});
  final Widget? trailing;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(meProvider).value;
    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 8, 14, 8),
      child: Row(children: [
        GestureDetector(onTap: () => context.push('/me'), child: Avatar(me?['avatar'] ?? '🙂', size: 44)),
        const SizedBox(width: 10),
        const CoinPill(),
        const Spacer(),
        if (trailing != null) trailing!,
      ]),
    );
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.chip, this.action});
  final String text;
  final String? chip;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 10),
        child: Row(children: [
          Text(text, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
          if (chip != null) Container(margin: const EdgeInsets.only(left: 8), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: const Color(0xFFE1F8EA), border: Border.all(color: const Color(0xFF16A05A)), borderRadius: BorderRadius.circular(99)), child: Text(chip!, style: const TextStyle(color: Color(0xFF16A05A), fontWeight: FontWeight.w600))),
          const Spacer(),
          if (action != null) action!,
        ]),
      );
}

class PersonCard extends StatelessWidget {
  const PersonCard({super.key, required this.user, required this.chat, required this.onTap});
  final Map user;
  final bool chat;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Container(
        width: 118,
        margin: const EdgeInsets.only(right: 10),
        padding: const EdgeInsets.fromLTRB(8, 12, 8, 10),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x1A4B27C4), blurRadius: 8, offset: Offset(0, 2))]),
        child: Column(children: [
          Avatar(user['avatar'] ?? '🙂', size: 72, online: true),
          const SizedBox(height: 4),
          Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 1), decoration: BoxDecoration(color: Colors.white, border: Border.all(color: Colors.black12), borderRadius: BorderRadius.circular(10)), child: Text(langLabel[user['language']] ?? '${user['language']}', style: const TextStyle(fontSize: 12))),
          const SizedBox(height: 6),
          Text('${user['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              onPressed: onTap,
              icon: Icon(chat ? Icons.chat_bubble : Icons.call, size: 16),
              label: Text(chat ? 'Chat' : 'Join', maxLines: 1),
              style: FilledButton.styleFrom(
                backgroundColor: chat ? const Color(0xFFFFE6EE) : const Color(0xFF19A8D8),
                foregroundColor: chat ? const Color(0xFFE5265E) : Colors.white,
                shape: const StadiumBorder(side: BorderSide.none),
                padding: const EdgeInsets.symmetric(horizontal: 4),
              ),
            ),
          ),
        ]),
      );
}
