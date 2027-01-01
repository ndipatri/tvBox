import 'dart:async';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';

import '../domain/picture_shape.dart';
import 'box_picture.dart';

final class MeasuredPicture extends StatefulWidget {
  final Uint8List bytes;
  final String name;
  final BoxFit fit;
  final Alignment alignment;
  final void Function(PictureShape shape) onMeasured;

  const MeasuredPicture({super.key, required this.bytes, required this.name, required this.fit, required this.alignment, required this.onMeasured});

  @override
  State<MeasuredPicture> createState() => _MeasuredPictureState();
}

final class _MeasuredPictureState extends State<MeasuredPicture> {
  late final ImageStreamListener _listener = ImageStreamListener(_arrived, onError: _unreadable);
  late ImageStream _stream;

  @override
  void initState() {
    super.initState();
    _listen();
  }

  @override
  void didUpdateWidget(MeasuredPicture old) {
    super.didUpdateWidget(old);
    if (identical(old.bytes, widget.bytes)) return;
    _stream.removeListener(_listener);
    _listen();
  }

  @override
  void dispose() {
    _stream.removeListener(_listener);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DrawnPicture(bytes: widget.bytes, name: widget.name, fit: widget.fit, alignment: widget.alignment, onShown: _nothing);

  void _listen() {
    _stream = MemoryImage(widget.bytes).resolve(ImageConfiguration.empty)..addListener(_listener);
  }

  void _arrived(ImageInfo info, bool now) {
    final shape = PictureShape(info.image.width / info.image.height);
    info.dispose();
    unawaited(Future.microtask(() => _say(shape)));
  }

  void _say(PictureShape shape) {
    if (mounted) widget.onMeasured(shape);
  }

  void _unreadable(Object error, StackTrace? stack) {}

  void _nothing() {}
}
