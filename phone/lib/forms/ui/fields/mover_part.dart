import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../forms_notifier.dart';
import 'slider_part.dart';

final class MoverPart extends StatelessWidget {
  final DrawnPart part;

  const MoverPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) => switch (context.watch<FormsNotifier>().state) {
    FormNow(:final form) when form.hasNothingToMove(part.id) => Semantics(
      container: true,
      child: Text('This fits the space exactly.', style: TextStyle(color: context.colors.onSurfaceVariant)),
    ),
    FormNow() || NoFormNow() => SliderPart(part),
  };
}
