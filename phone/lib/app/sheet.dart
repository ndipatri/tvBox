import 'package:material_ui/material_ui.dart';

import 'look.dart';

final class Sheet extends StatelessWidget {
  final List<Widget> children;

  const Sheet({super.key, required this.children});

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    child: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: widest),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 24, 16, 40),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 14, children: children),
        ),
      ),
    ),
  );
}

final class Panel extends StatelessWidget {
  final List<Widget> children;

  const Panel({super.key, required this.children});

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(color: context.colors.surfaceContainer, borderRadius: BorderRadius.circular(14)),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 14, children: children),
    ),
  );
}
