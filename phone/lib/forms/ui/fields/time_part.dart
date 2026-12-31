import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../box/domain/json.dart';
import 'labelled.dart';

sealed class _Picked {}

final class _NoTime implements _Picked {
  const _NoTime();
}

final class _At implements _Picked {
  final TimeOfDay time;

  const _At(this.time);
}

final class TimePart extends StatelessWidget {
  static const _five = TimeOfDay(hour: 17, minute: 0);

  final DrawnPart part;

  const TimePart(this.part, {super.key});

  @override
  Widget build(BuildContext context) {
    final words = switch (_picked) {
      _NoTime() => 'Pick a time',
      _At(:final time) => _inWords(time),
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
          if (_picked is _At && !_isNeeded)
            OutlinedButton(
              onPressed: _clear,
              child: Text('Clear', semanticsLabel: 'Clear ${part.label}'),
            ),
        ],
      ),
    );
  }

  _Picked get _picked => switch (part.text.split(':')) {
    [final hour, final minute] => _At(TimeOfDay(hour: int.parse(hour), minute: int.parse(minute))),
    _ => const _NoTime(),
  };

  bool get _isNeeded => part.part.value.maps('@checks').isNotEmpty;

  Future<void> _open(BuildContext context) async {
    final initial = switch (_picked) {
      _NoTime() => _five,
      _At(:final time) => time,
    };
    if (await showTimePicker(context: context, initialTime: initial) case final TimeOfDay time) part.change('${_two(time.hour)}:${_two(time.minute)}');
  }

  void _clear() => part.change('');

  String _two(int number) => '$number'.padLeft(2, '0');

  String _inWords(TimeOfDay time) => '${time.hourOfPeriod == 0 ? 12 : time.hourOfPeriod}:${_two(time.minute)} ${time.period == DayPeriod.am ? 'AM' : 'PM'}';
}
