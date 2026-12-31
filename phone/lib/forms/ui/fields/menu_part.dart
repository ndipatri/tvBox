import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/menu.dart';
import '../../../box/domain/json.dart';
import 'labelled.dart';

final class MenuPart extends StatelessWidget {
  final DrawnPart part;

  const MenuPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) => Labelled(
    part: part,
    child: Menu(
      label: part.label,
      heading: '',
      picked: part.picked.firstOrNull ?? '',
      options: [
        const MenuOption(value: '', label: 'Pick one'),
        for (final option in part.part.value.maps('options')) MenuOption(value: option.text('value'), label: option.text('label')),
      ],
      onPicked: _pick,
    ),
  );

  void _pick(String value) => part.change(value.isEmpty ? const <String>[] : [value]);
}
