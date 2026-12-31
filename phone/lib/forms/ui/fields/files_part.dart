import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../../../box/domain/surface_message.dart';
import '../../../pictures/ui/box_picture.dart';
import '../../domain/open_form.dart';
import '../forms_notifier.dart';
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
          for (final line in form.linesOf(part.id)) _Line(key: ValueKey(line.ref), part: part.id, line: line),
        ],
      ),
    ),
  };

  void _pick(BuildContext context) => unawaited(context.read<FormsNotifier>().pickFiles(part.id));
}

final class _Line extends StatelessWidget {
  final PartId part;
  final FileLine line;

  const _Line({super.key, required this.part, required this.line});

  @override
  Widget build(BuildContext context) {
    final note = line.noteFor(context.select((FormsNotifier forms) => forms.tv));
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border.all(color: context.colors.outline),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Row(
          spacing: 12,
          children: [
            SizedBox(
              width: 56,
              child: switch (line.thumb) {
                NoThumb() => const Icon(Icons.perm_media_outlined),
                PhotoThumb(:final bytes) => ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 72),
                  child: DrawnPicture(bytes: bytes, name: 'The photo you picked', fit: BoxFit.contain, onShown: _nothing),
                ),
              },
            ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(line.says, style: context.letters.bodySmall),
                  if (note.isNotEmpty) Text(note, style: TextStyle(color: context.colors.error, fontSize: 15)),
                ],
              ),
            ),
            OutlinedButton(
              onPressed: () => _takeOut(context),
              child: Text('Take out', semanticsLabel: 'Take out ${line.called}'),
            ),
          ],
        ),
      ),
    );
  }

  void _takeOut(BuildContext context) => unawaited(context.read<FormsNotifier>().takeOut(part, line.ref));

  void _nothing() {}
}
