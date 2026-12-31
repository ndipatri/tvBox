import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../domain/slider_scale.dart';
import 'labelled.dart';

final class SliderPart extends StatelessWidget {
  final DrawnPart part;

  const SliderPart(this.part, {super.key});

  @override
  Widget build(BuildContext context) {
    final scale = _scale;
    final least = scale.least.toDouble();
    final most = scale.most.toDouble();
    final now = switch (part.value) {
      final num value => value.toDouble(),
      _ => least,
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
                      value: now.clamp(least, most),
                      min: least,
                      max: most,
                      divisions: scale.steps > 0 ? scale.steps : null,
                      semanticFormatterCallback: scale.inWords,
                      onChanged: (value) => part.change(scale.nearest(value)),
                    ),
                  ),
                ),
              ),
            ),
          ),
          SizedBox(
            width: 52,
            child: ExcludeSemantics(child: Text(scale.inWords(now), textAlign: TextAlign.end)),
          ),
        ],
      ),
    );
  }

  SliderScale get _scale => SliderScale.fromMap(part.part.value);
}
