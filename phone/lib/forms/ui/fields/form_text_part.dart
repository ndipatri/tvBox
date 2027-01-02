import 'package:flutter/widgets.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../forms_notifier.dart';
import 'text_part.dart';

final class FormTextPart extends StatelessWidget {
  final DrawnPart part;

  const FormTextPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) => TextPart(part, note: context.select((FormsNotifier forms) => forms.noteAt(part.id)));
}
