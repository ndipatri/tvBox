sealed class TimeOfForm {
  factory TimeOfForm.fromText(String text) => switch (text.split(':').map(int.tryParse).toList()) {
    [final int hour, final int minute] => TimeOnClock(hour: hour, minute: minute),
    _ => const NoTime(),
  };
}

final class NoTime implements TimeOfForm {
  const NoTime();
}

final class TimeOnClock implements TimeOfForm {
  final int hour;
  final int minute;

  const TimeOnClock({required this.hour, required this.minute});

  String get inWords => '${hour % 12 == 0 ? 12 : hour % 12}:${_two(minute)} ${hour < 12 ? 'AM' : 'PM'}';

  String toText() => '${_two(hour)}:${_two(minute)}';

  String _two(int number) => '$number'.padLeft(2, '0');
}
