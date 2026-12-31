import 'form_rules.dart';

final class DayOfYear {
  final String month;
  final String day;

  const DayOfYear({required this.month, required this.day});

  factory DayOfYear.fromText(String text) => switch (text.split('-')) {
    [final month, final day] => DayOfYear(month: month, day: day),
    _ => const DayOfYear(month: '', day: ''),
  };

  DayOfYear inMonth(String next, List<Month> months) => DayOfYear(month: next, day: (int.tryParse(day) ?? 0) <= daysIn(next, months) ? day : '');

  DayOfYear on(String next) => DayOfYear(month: month, day: next);

  String toText() => month.isEmpty ? '' : '$month-$day';

  static int daysIn(String month, List<Month> months) => switch (int.tryParse(month)) {
    final int number when number >= 1 && number <= months.length => months[number - 1].days,
    _ => 0,
  };

  static String twoDigits(int number) => '$number'.padLeft(2, '0');
}
