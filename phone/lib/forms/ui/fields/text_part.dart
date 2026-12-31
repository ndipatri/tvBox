import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../box/domain/json.dart';

enum _Kind { short, long, number }

final class TextPart extends StatefulWidget {
  final DrawnPart part;

  const TextPart(this.part, {super.key});

  @override
  State<TextPart> createState() => _TextPartState();
}

final class _TextPartState extends State<TextPart> {
  static const _longest = 500;

  late final TextEditingController _words = TextEditingController(text: widget.part.text);

  @override
  void dispose() {
    _words.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    hint: widget.part.text,
    validationResult: widget.part.wrong.isEmpty ? SemanticsValidationResult.none : SemanticsValidationResult.invalid,
    child: TextField(
      controller: _words,
      autofillHints: null,
      minLines: _kind == _Kind.long ? 3 : 1,
      maxLines: _kind == _Kind.long ? 8 : 1,
      keyboardType: switch (_kind) {
        _Kind.short => TextInputType.text,
        _Kind.long => TextInputType.multiline,
        _Kind.number => const TextInputType.numberWithOptions(decimal: true),
      },
      inputFormatters: [LengthLimitingTextInputFormatter(_longest)],
      decoration: InputDecoration(
        labelText: widget.part.label,
        hintText: widget.part.part.value.text('placeholder'),
        errorText: widget.part.wrong.isEmpty ? null : widget.part.wrong,
      ),
      onChanged: widget.part.change,
    ),
  );

  _Kind get _kind => switch (widget.part.part.value.text('variant')) {
    'longText' => _Kind.long,
    'number' => _Kind.number,
    _ => _Kind.short,
  };
}
