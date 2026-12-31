import 'package:material_ui/material_ui.dart';

import 'look.dart';

final class WebLink extends StatelessWidget {
  final String words;
  final void Function() onTap;

  const WebLink(this.words, {super.key, required this.onTap});

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    link: true,
    label: words,
    onTap: onTap,
    excludeSemantics: true,
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Text(
          words,
          style: TextStyle(color: context.colors.primary, fontSize: 15, decoration: TextDecoration.underline, decorationColor: context.colors.primary),
        ),
      ),
    ),
  );
}
