import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../box/domain/json.dart';
import '../../domain/media.dart';
import 'labelled.dart';
import 'media_tiles.dart';

final class MediaPart extends StatelessWidget {
  final DrawnPart part;

  const MediaPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) {
    final all = [...part.part.value.maps('options').map(Media.fromMap)];
    final sections = MediaSection.of(all);
    final picking = PickingSeveral(picked: part.picked, onPicked: part.change);
    return Labelled(
      part: part,
      child: sections.length < 2
          ? MediaTiles(media: all, picking: picking)
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (index, section) in sections.indexed)
                  MediaSectionTiles(
                    key: ValueKey(section.title),
                    title: section.title,
                    media: section.media,
                    picking: picking,
                    opensAlone: index == 0 && part.picked.isEmpty,
                  ),
              ],
            ),
    );
  }
}
