import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../app/look.dart';
import '../domain/notices_hub.dart';
import 'notices_notifier.dart';

final class NoticeLine extends StatelessWidget {
  const NoticeLine({super.key});

  @override
  Widget build(BuildContext context) => switch (context.watch<NoticesNotifier>().notice) {
    Quiet() => const SizedBox.shrink(),
    Told(:final words) => _Line(words: words, color: context.colors.primary),
    WentWrong(:final words) => _Line(words: words, color: context.colors.error),
  };
}

final class _Line extends StatelessWidget {
  final String words;
  final Color color;

  const _Line({required this.words, required this.color});

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    container: true,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Text(
        words,
        style: TextStyle(color: color, fontWeight: FontWeight.w600),
      ),
    ),
  );
}
