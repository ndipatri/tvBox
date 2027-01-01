import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../box/domain/box.dart';
import '../domain/pictures_hub.dart';
import 'box_picture.dart';
import 'pictures_notifier.dart';

BoxPath smallPictureOf(String media) => BoxPath('/api/uploads/picture?name=${Uri.encodeComponent(media.replaceFirst(RegExp('^photos/'), ''))}');

final class SmallPicture extends StatefulWidget {
  final BoxPath path;
  final String name;

  const SmallPicture({super.key, required this.path, required this.name});

  @override
  State<SmallPicture> createState() => _SmallPictureState();
}

final class _SmallPictureState extends State<SmallPicture> {
  late final PicturesNotifier _pictures = context.read<PicturesNotifier>();

  @override
  void initState() {
    super.initState();
    _pictures.want(widget.path, Wanting.list);
  }

  @override
  void dispose() {
    _pictures.leave(widget.path, Wanting.list);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      PictureOr(path: widget.path, name: widget.name, fit: BoxFit.contain, alignment: Alignment.center, instead: const SizedBox(width: 60, height: 24));
}

final class PictureOr extends StatelessWidget {
  final BoxPath path;
  final String name;
  final BoxFit fit;
  final Alignment alignment;
  final Widget instead;

  const PictureOr({super.key, required this.path, required this.name, required this.fit, required this.alignment, required this.instead});

  @override
  Widget build(BuildContext context) => switch (context.select((PicturesNotifier pictures) => pictures.shown(path))) {
    NotYet() => instead,
    There(:final bytes) => DrawnPicture(bytes: bytes, name: name, fit: fit, alignment: alignment, onShown: _nothing),
  };

  void _nothing() {}
}
