import 'package:material_ui/material_ui.dart';

import 'look.dart';

enum HeadingLevel { page, part }

final class Heading extends StatelessWidget {
  final String words;
  final HeadingLevel level;

  const Heading(this.words, {super.key, required this.level});

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    header: true,
    headingLevel: switch (level) {
      HeadingLevel.page => 1,
      HeadingLevel.part => 2,
    },
    child: Text(
      words,
      style: switch (level) {
        HeadingLevel.page => context.letters.headlineSmall,
        HeadingLevel.part => context.letters.titleMedium,
      },
    ),
  );
}
