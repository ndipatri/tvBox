import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../../../box/domain/json.dart';
import '../../../pictures/domain/pictures_hub.dart';
import '../../../pictures/ui/pictures_notifier.dart';
import '../../../pictures/ui/small_picture.dart';
import '../../../pictures/ui/viewed.dart';
import '../forms_notifier.dart';
import 'labelled.dart';

typedef _Media = ({String value, String label});

final class MediaPart extends StatelessWidget {
  final DrawnPart part;

  const MediaPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) {
    final all = [for (final option in part.part.value.maps('options')) (value: option.text('value'), label: option.text('label'))];
    final sections = [
      (title: 'Added on this box', media: [...all.where(_isUpload)]),
      (title: 'From GitHub', media: [...all.where((one) => !_isUpload(one))]),
    ].where((section) => section.media.isNotEmpty).toList();
    return Labelled(
      part: part,
      child: sections.length < 2
          ? _Tiles(part: part, media: all)
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (index, section) in sections.indexed)
                  _Section(key: ValueKey(section.title), part: part, title: section.title, media: section.media, opensAlone: index == 0 && part.picked.isEmpty),
              ],
            ),
    );
  }

  bool _isUpload(_Media one) => one.value.startsWith('photos/');
}

final class _Section extends StatefulWidget {
  final DrawnPart part;
  final String title;
  final List<_Media> media;
  final bool opensAlone;

  const _Section({super.key, required this.part, required this.title, required this.media, required this.opensAlone});

  @override
  State<_Section> createState() => _SectionState();
}

final class _SectionState extends State<_Section> {
  late bool _open = widget.opensAlone || _ticked > 0;

  @override
  Widget build(BuildContext context) {
    final count = '$_ticked of ${widget.media.length} ticked';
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
        if (_open) _Tiles(part: widget.part, media: widget.media),
      ],
    );
  }

  int get _ticked => widget.media.where((one) => widget.part.picked.contains(one.value)).length;

  void _turn() => setState(() => _open = !_open);
}

final class _Tiles extends StatelessWidget {
  final DrawnPart part;
  final List<_Media> media;

  const _Tiles({required this.part, required this.media});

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
          on: part.picked.contains(one.value),
          onChanged: ({required on}) => _tick(one, on: on),
        ),
    ],
  );

  void _tick(_Media one, {required bool on}) => part.change([...part.picked.where((value) => value != one.value), if (on) one.value]);
}

final class _Tile extends StatelessWidget {
  final _Media media;
  final bool on;
  final void Function({required bool on}) onChanged;

  const _Tile({super.key, required this.media, required this.on, required this.onChanged});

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
          onTap: _turn,
          excludeFromSemantics: true,
          child: Semantics(
            explicitChildNodes: true,
            label: media.label,
            checked: on,
            onTap: _turn,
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
                      child: Icon(on ? Icons.check_box : Icons.check_box_outline_blank, color: on ? colors.primary : Colors.white, size: 26),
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

  void _turn() => onChanged(on: !on);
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
