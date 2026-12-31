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
            child: MergeSemantics(
              child: Semantics(
                label: part.label,
                child: Slider(
                  value: now.clamp(_least, _most),
                  min: _least,
                  max: _most,
                  divisions: steps > 0 ? steps : null,
                  semanticFormatterCallback: _words,
                  onChanged: part.change,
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

  String _words(double value) => value.toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '');
}
