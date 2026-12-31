import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/let_go.dart';
import '../../../box/domain/json.dart';

final class ButtonPart extends StatelessWidget {
  final DrawnPart part;
  final String words;

  const ButtonPart(this.part, {super.key, required this.words});

  @override
  Widget build(BuildContext context) {
    final onPressed = part.off ? null : lettingGo(part.tap);
    final label = Text(words);
    return part.part.value.text('variant') == 'primary' ? FilledButton(onPressed: onPressed, child: label) : OutlinedButton(onPressed: onPressed, child: label);
  }
}
