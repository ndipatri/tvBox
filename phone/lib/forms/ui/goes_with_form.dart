import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../box/domain/surface_message.dart';
import 'forms_notifier.dart';

final class GoesWithForm extends StatefulWidget {
  final SurfaceId form;
  final Widget child;

  const GoesWithForm({super.key, required this.form, required this.child});

  @override
  State<GoesWithForm> createState() => _GoesWithFormState();
}

final class _GoesWithFormState extends State<GoesWithForm> {
  late final FormsNotifier _forms = context.read<FormsNotifier>();

  @override
  void initState() {
    super.initState();
    _forms.addListener(_look);
  }

  @override
  void dispose() {
    _forms.removeListener(_look);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;

  void _look() {
    if (_forms.isOpen(widget.form)) return;
    _forms.removeListener(_look);
    if (ModalRoute.isCurrentOf(context) ?? false) Navigator.of(context).pop();
  }
}
