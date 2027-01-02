import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../../../box/domain/json.dart';

enum _Kind { short, long, number }

final class TextPart extends StatefulWidget {
  final DrawnPart part;
  final String note;

  const TextPart(this.part, {super.key, required this.note});

  @override
  State<TextPart> createState() => _TextPartState();
}

final class _TextPartState extends State<TextPart> {
  static const _longest = 500;

  late final TextEditingController _words = TextEditingController(text: widget.part.text);

  @override
  void didUpdateWidget(TextPart old) {
    super.didUpdateWidget(old);
    final text = widget.part.text;
    if (text == old.part.text || text == _words.text) return;
    _words.value = TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }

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
        helperText: widget.note.isEmpty ? null : widget.note,
        helperStyle: TextStyle(color: context.colors.primary, fontSize: 15),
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
