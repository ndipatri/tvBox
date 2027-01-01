import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../app/look.dart';
import '../../../box/domain/surface_message.dart';
import '../../../pictures/ui/box_picture.dart';
import '../../domain/open_form.dart';
import '../forms_notifier.dart';

final class FileLineView extends StatelessWidget {
  final PartId part;
  final FileLine line;
  final String note;

  const FileLineView({super.key, required this.part, required this.line, required this.note});

  @override
  Widget build(BuildContext context) => DecoratedBox(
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
                child: DrawnPicture(bytes: bytes, name: 'The photo you picked', fit: BoxFit.contain, alignment: Alignment.center, onShown: _nothing),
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

  void _takeOut(BuildContext context) => unawaited(context.read<FormsNotifier>().takeOut(part, line.ref));

  void _nothing() {}
}
