import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../app/look.dart';
import '../../../pictures/domain/pictures_hub.dart';
import '../../../pictures/ui/pictures_notifier.dart';
import '../../../pictures/ui/small_picture.dart';
import '../../../pictures/ui/viewed.dart';
import '../../domain/media.dart';
import '../forms_notifier.dart';

sealed class MediaPicking {
  List<String> get picked;
  void turn(String value);
  String countOf(int ticked, int all);
}

final class PickingSeveral implements MediaPicking {
  @override
  final List<String> picked;
  final void Function(List<String> picked) onPicked;

  const PickingSeveral({required this.picked, required this.onPicked});

  @override
  void turn(String value) => onPicked([...picked.where((one) => one != value), if (!picked.contains(value)) value]);

  @override
  String countOf(int ticked, int all) => '$ticked of $all ticked';
}

final class PickingOne implements MediaPicking {
  @override
  final List<String> picked;
  final void Function(String value) onChosen;

  const PickingOne({required this.picked, required this.onChosen});

  @override
  void turn(String value) => onChosen(value);

  @override
  String countOf(int ticked, int all) => ticked > 0 ? '1 of $all chosen' : '$all to choose from';
}

final class MediaSectionTiles extends StatefulWidget {
  final String title;
  final List<Media> media;
  final MediaPicking picking;
  final bool opensAlone;

  const MediaSectionTiles({super.key, required this.title, required this.media, required this.picking, required this.opensAlone});

  @override
  State<MediaSectionTiles> createState() => _MediaSectionTilesState();
}

final class _MediaSectionTilesState extends State<MediaSectionTiles> {
  late bool _open = widget.opensAlone || _ticked > 0;

  @override
  Widget build(BuildContext context) {
    final count = widget.picking.countOf(_ticked, widget.media.length);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          container: true,
          button: true,
          expanded: _open,
          label: '${widget.title}, $count',
          onTap: _turn,
          excludeSemantics: true,
          child: InkWell(
            onTap: _turn,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Row(
                spacing: 10,
                children: [
                  Icon(_open ? Icons.arrow_drop_down : Icons.arrow_right, color: context.colors.primary),
                  Expanded(child: Text(widget.title)),
                  Text(count, style: context.letters.bodySmall),
                ],
              ),
            ),
          ),
        ),
        if (_open) MediaTiles(media: widget.media, picking: widget.picking),
      ],
    );
  }

  int get _ticked => widget.media.where((one) => widget.picking.picked.contains(one.value)).length;

  void _turn() => setState(() => _open = !_open);
}

final class MediaTiles extends StatelessWidget {
  final List<Media> media;
  final MediaPicking picking;

  const MediaTiles({super.key, required this.media, required this.picking});

  @override
  Widget build(BuildContext context) => GridView.count(
    crossAxisCount: 3,
    shrinkWrap: true,
    primary: false,
    physics: const NeverScrollableScrollPhysics(),
    padding: EdgeInsets.zero,
    mainAxisSpacing: 8,
    crossAxisSpacing: 8,
    children: [
      for (final one in media)
        _Tile(
          key: ValueKey(one.value),
          media: one,
          on: picking.picked.contains(one.value),
          onlyOne: picking is PickingOne,
          onTurned: () => picking.turn(one.value),
        ),
    ],
  );
}

final class _Tile extends StatelessWidget {
  final Media media;
  final bool on;
  final bool onlyOne;
  final void Function() onTurned;

  const _Tile({super.key, required this.media, required this.on, required this.onlyOne, required this.onTurned});

  @override
  Widget build(BuildContext context) {
    final pictures = context.read<PicturesNotifier>();
    final path = smallPictureOf(media.value);
    final colors = context.colors;
    return InView(
      onCame: () => pictures.want(path, Wanting.form),
      onWent: () => pictures.leave(path, Wanting.form),
      child: Semantics(
        container: true,
        child: InkWell(
          onTap: onTurned,
          excludeFromSemantics: true,
          child: Semantics(
            explicitChildNodes: true,
            label: media.label,
            checked: on,
            inMutuallyExclusiveGroup: onlyOne,
            onTap: onTurned,
            child: DecoratedBox(
              position: DecorationPosition.foreground,
              decoration: BoxDecoration(
                border: Border.all(width: 3, color: on ? colors.primary : colors.outline),
                borderRadius: BorderRadius.circular(12),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    PictureOr(
                      path: path,
                      name: media.label,
                      fit: BoxFit.cover,
                      alignment: Alignment.center,
                      instead: Center(
                        child: Padding(
                          padding: const EdgeInsets.all(6),
                          child: Text(media.label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13)),
                        ),
                      ),
                    ),
                    Positioned(
                      top: 6,
                      left: 6,
                      child: Icon(
                        switch ((onlyOne, on)) {
                          (true, true) => Icons.radio_button_checked,
                          (true, false) => Icons.radio_button_unchecked,
                          (false, true) => Icons.check_box,
                          (false, false) => Icons.check_box_outline_blank,
                        },
                        color: on ? colors.primary : Colors.white,
                        size: 26,
                      ),
                    ),
                    if (context.read<FormsNotifier>().isVideo(media.value)) const Positioned(right: 6, bottom: 6, child: _VideoMark()),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

final class _VideoMark extends StatelessWidget {
  const _VideoMark();

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    child: DecoratedBox(
      decoration: BoxDecoration(color: const Color(0xb3000000), borderRadius: BorderRadius.circular(6)),
      child: const Padding(
        padding: EdgeInsets.symmetric(horizontal: 7, vertical: 2),
        child: Text('Video', style: TextStyle(color: Colors.white, fontSize: 12)),
      ),
    ),
  );
}
