import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../box/domain/json.dart';
import 'labelled.dart';

final class SliderPart extends StatelessWidget {
  final DrawnPart part;

  const SliderPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) {
    final steps = part.part.value.number('steps').toInt();
    final now = switch (part.value) {
      final num value => value.toDouble(),
      _ => _least,
    };
    return Labelled(
      part: part,
      child: Row(
        children: [
          Expanded(
            child: SizedBox(
              height: 48,
              child: Overlay.wrap(
                child: MergeSemantics(
                  child: Semantics(
                    label: part.label,
                    child: Slider(
                      value: now.clamp(_least, _most),
                      min: _least,
                      max: _most,
                      divisions: steps > 0 ? steps : null,
                      semanticFormatterCallback: _words,
                      onChanged: (value) => part.change(num.parse(_words(value))),
                    ),
                  ),
                ),
              ),
            ),
          ),
          SizedBox(
            width: 52,
            child: ExcludeSemantics(child: Text(_words(now), textAlign: TextAlign.end)),
          ),
        ],
      ),
    );
  }

  double get _least => part.part.value.number('min').toDouble();

  double get _most => part.part.value.number('max').toDouble();

  int get _decimals {
    final steps = part.part.value.number('steps');
    final smallest = (_most - _least) / (steps > 0 ? steps : 10);
    return smallest > 0 ? (2 - (log(smallest) / ln10).floor()).clamp(2, 12) : 2;
  }

  String _words(double value) => value.toStringAsFixed(_decimals).replaceFirst(RegExp(r'\.?0+$'), '');
}
