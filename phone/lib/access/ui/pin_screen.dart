import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../app/heading.dart';
import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../app/plain_field.dart';
import '../../app/sheet.dart';
import '../../notices/ui/notice_line.dart';
import '../domain/company.dart';
import 'access_notifier.dart';

final class PinScreen extends StatefulWidget {
  const PinScreen({super.key});

  @override
  State<PinScreen> createState() => _PinScreenState();
}

final class _PinScreenState extends State<PinScreen> {
  final TextEditingController _pin = TextEditingController();

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Sheet(
    children: [
      const Heading('Ask the box', level: HeadingLevel.page),
      Text("Type the chat's PIN. If you opened this from your Home Screen, it asks once more.", style: TextStyle(color: context.colors.onSurfaceVariant)),
      Panel(
        children: [
          PlainField(label: 'PIN', kind: FieldKind.digits, longest: 12, controller: _pin, onSubmitted: _submitted),
          FilledButton(onPressed: context.watch<AccessNotifier>().working ? null : lettingGo(_open), child: const Text('Open the chat')),
        ],
      ),
      const NoticeLine(),
    ],
  );

  void _open() => unawaited(context.read<AccessNotifier>().enter(Pin(_pin.text)));

  void _submitted(String text) => _open();
}
