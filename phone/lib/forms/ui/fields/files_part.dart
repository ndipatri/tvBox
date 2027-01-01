import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../forms_notifier.dart';
import 'file_line_view.dart';
import 'labelled.dart';

final class FilesPart extends StatelessWidget {
  final DrawnPart part;

  const FilesPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) => switch (context.watch<FormsNotifier>().state) {
    NoFormNow() => const SizedBox.shrink(),
    FormNow(:final form) => Labelled(
      part: part,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          OutlinedButton(
            onPressed: form.picking.contains(part.id) ? null : () => _pick(context),
            child: Text('Pick photos or videos', semanticsLabel: '${part.label}, pick photos or videos'),
          ),
          for (final line in form.linesOf(part.id))
            FileLineView(key: ValueKey(line.ref), part: part.id, line: line, note: line.noteFor(context.read<FormsNotifier>().tv)),
        ],
      ),
    ),
  };

  void _pick(BuildContext context) => unawaited(context.read<FormsNotifier>().pickFiles(part.id));
}
