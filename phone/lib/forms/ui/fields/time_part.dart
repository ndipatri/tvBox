import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../box/domain/json.dart';
import '../../../box/domain/surface_message.dart';
import '../../domain/time_of_form.dart';
import '../goes_with_form.dart';
import 'labelled.dart';

final class TimePart extends StatelessWidget {
  static const _five = TimeOnClock(hour: 17, minute: 0);

  final DrawnPart part;
  final SurfaceId form;

  const TimePart(this.part, {super.key, required this.form});

  @override
  Widget build(BuildContext context) {
    final words = switch (_picked) {
      NoTime() => 'Pick a time',
      TimeOnClock(:final inWords) => inWords,
    };
    return Labelled(
      part: part,
      child: Row(
        spacing: 8,
        children: [
          Expanded(
            child: OutlinedButton(
              onPressed: () => unawaited(_open(context)),
              child: Text(words, semanticsLabel: '${part.label}, $words'),
            ),
          ),
          if (_picked is TimeOnClock && !_isNeeded)
            OutlinedButton(
              onPressed: _clear,
              child: Text('Clear', semanticsLabel: 'Clear ${part.label}'),
            ),
        ],
      ),
    );
  }

  TimeOfForm get _picked => TimeOfForm.fromText(part.text);

  bool get _isNeeded => part.part.value.maps('@checks').isNotEmpty;

  Future<void> _open(BuildContext context) async {
    final initial = switch (_picked) {
      NoTime() => _five,
      final TimeOnClock time => time,
    };
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: initial.hour, minute: initial.minute),
      builder: (context, clock) => GoesWithForm(form: form, child: clock ?? const SizedBox.shrink()),
    );
    if (picked case TimeOfDay(:final hour, :final minute)) part.change(TimeOnClock(hour: hour, minute: minute).toText());
  }

  void _clear() => part.change('');
}
