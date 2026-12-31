import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../../../box/domain/box.dart';
import '../../../box/domain/json.dart';
import '../../../pictures/ui/box_picture.dart';

final class PicturePart extends StatelessWidget {
  final DrawnPart part;
  final BoxPath path;

  const PicturePart(this.part, {super.key, required this.path});

  @override
  Widget build(BuildContext context) {
    final words = part.part.value.text('description');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 6,
      children: [
        BoxPicture(path: path, turned: 0, highest: MediaQuery.sizeOf(context).height * 0.3, onShown: _nothing),
        if (words.isNotEmpty) Text(words, style: context.letters.bodySmall),
      ],
    );
  }

  void _nothing() {}
}
