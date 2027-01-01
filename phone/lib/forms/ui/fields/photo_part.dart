import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../../../pictures/ui/box_picture.dart';
import '../../domain/open_form.dart';
import '../forms_notifier.dart';
import 'labelled.dart';

final class PhotoPart extends StatelessWidget {
  final DrawnPart part;

  const PhotoPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) {
    final (stage, picking) = context.select(
      (FormsNotifier forms) => switch (forms.state) {
        FormNow(:final form) => (form.photoOf(part.id), form.picking.contains(part.id)),
        NoFormNow() => (const NoPhoto(), false),
      },
    );
    return Labelled(
      part: part,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 8,
        children: [
          OutlinedButton(
            onPressed: picking ? null : () => _pick(context),
            child: Text('Pick a photo', semanticsLabel: '${part.label}, pick a photo'),
          ),
          if (stage case PhotoShown(:final bytes))
            ConstrainedBox(
              constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.3),
              child: DrawnPicture(bytes: bytes, name: 'The photo you picked', fit: BoxFit.contain, alignment: Alignment.center, onShown: _nothing),
            )
          else if (stage.says.isNotEmpty)
            Text(stage.says, style: context.letters.bodySmall),
        ],
      ),
    );
  }

  void _pick(BuildContext context) => unawaited(context.read<FormsNotifier>().pickPhoto(part.id));

  void _nothing() {}
}
