import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../a2ui/parts.dart';
import '../../../app/look.dart';

final class Labelled extends StatelessWidget {
  final DrawnPart part;
  final Widget child;

  const Labelled({super.key, required this.part, required this.child});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 6,
    children: [
      Text(part.label, style: context.letters.titleSmall),
      MarkedPart(wrong: part.wrong, child: child),
      WrongWords(part.wrong),
    ],
  );
}

final class WrongWords extends StatelessWidget {
  final String words;

  const WrongWords(this.words, {super.key});

  @override
  Widget build(BuildContext context) => words.isEmpty
      ? const SizedBox.shrink()
      : Semantics(
          liveRegion: true,
          container: true,
          child: Text(words, style: TextStyle(color: context.colors.error, fontSize: 15)),
        );
}
