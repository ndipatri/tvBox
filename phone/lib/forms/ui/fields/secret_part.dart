import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../a2ui/parts.dart';

final class SecretPart extends StatefulWidget {
  final DrawnPart part;

  const SecretPart(this.part, {super.key});

  @override
  State<SecretPart> createState() => _SecretPartState();
}

final class _SecretPartState extends State<SecretPart> {
  static const _longest = 500;

  final TextEditingController _secret = TextEditingController();

  @override
  void didUpdateWidget(SecretPart old) {
    super.didUpdateWidget(old);
    if (widget.part.text.isEmpty && _secret.text.isNotEmpty) _secret.clear();
  }

  @override
  void dispose() {
    _secret.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MarkedPart(
    wrong: widget.part.wrong,
    child: TextField(
      controller: _secret,
      obscureText: true,
      autofillHints: null,
      autocorrect: false,
      enableSuggestions: false,
      inputFormatters: [LengthLimitingTextInputFormatter(_longest)],
      decoration: InputDecoration(labelText: widget.part.label, errorText: widget.part.wrong.isEmpty ? null : widget.part.wrong),
      onChanged: widget.part.change,
    ),
  );
}
