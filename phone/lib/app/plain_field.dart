import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

enum FieldKind { words, secret, digits, amount }

final class PlainField extends StatelessWidget {
  final String label;
  final FieldKind kind;
  final int longest;
  final TextEditingController controller;
  final void Function(String text) onSubmitted;

  const PlainField({super.key, required this.label, required this.kind, required this.longest, required this.controller, required this.onSubmitted});

  @override
  Widget build(BuildContext context) => TextField(
    controller: controller,
    obscureText: kind == FieldKind.secret || kind == FieldKind.digits,
    autofillHints: null,
    autocorrect: false,
    enableSuggestions: false,
    keyboardType: switch (kind) {
      FieldKind.words || FieldKind.secret => TextInputType.text,
      FieldKind.digits => TextInputType.number,
      FieldKind.amount => const TextInputType.numberWithOptions(decimal: true),
    },
    inputFormatters: [LengthLimitingTextInputFormatter(longest)],
    decoration: InputDecoration(labelText: label),
    onSubmitted: onSubmitted,
  );
}
