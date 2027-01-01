import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../box/domain/box.dart';
import 'pictures_notifier.dart';

final class BoxPicture extends StatefulWidget {
  final BoxPath path;
  final int turned;
  final double highest;
  final void Function() onShown;

  const BoxPicture({super.key, required this.path, required this.turned, required this.highest, required this.onShown});

  @override
  State<BoxPicture> createState() => _BoxPictureState();
}

final class _BoxPictureState extends State<BoxPicture> {
  @override
  void initState() {
    super.initState();
    context.read<PicturesNotifier>().show(widget.path);
  }

  @override
  Widget build(BuildContext context) => switch (context.select((PicturesNotifier pictures) => pictures.shown(widget.path))) {
    NotYet() => const SizedBox.shrink(),
    There(:final bytes) => Padding(
      padding: const EdgeInsets.only(top: 8),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: widget.highest),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: RotatedBox(
            quarterTurns: -widget.turned ~/ 90,
            child: DrawnPicture(bytes: bytes, name: 'A picture from the box', fit: BoxFit.contain, alignment: Alignment.center, onShown: widget.onShown),
          ),
        ),
      ),
    ),
  };
}

final class DrawnPicture extends StatefulWidget {
  final Uint8List bytes;
  final String name;
  final BoxFit fit;
  final Alignment alignment;
  final void Function() onShown;

  const DrawnPicture({super.key, required this.bytes, required this.name, required this.fit, required this.alignment, required this.onShown});

  @override
  State<DrawnPicture> createState() => _DrawnPictureState();
}

final class _DrawnPictureState extends State<DrawnPicture> {
  bool _said = false;

  @override
  void didUpdateWidget(DrawnPicture old) {
    super.didUpdateWidget(old);
    if (!identical(old.bytes, widget.bytes)) _said = false;
  }

  @override
  Widget build(BuildContext context) => Image.memory(
    widget.bytes,
    semanticLabel: widget.name,
    fit: widget.fit,
    alignment: widget.alignment,
    gaplessPlayback: true,
    frameBuilder: _frame,
    errorBuilder: _unreadable,
  );

  Widget _frame(BuildContext context, Widget child, int? frame, bool now) {
    if (frame != null && !_said) {
      _said = true;
      widget.onShown();
    }
    return child;
  }

  Widget _unreadable(BuildContext context, Object error, StackTrace? stack) => const SizedBox.shrink();
}
