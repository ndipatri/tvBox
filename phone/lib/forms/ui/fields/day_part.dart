import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/menu.dart';
import '../../domain/form_rules.dart';
import 'labelled.dart';

final class DayPart extends StatelessWidget {
  final DrawnPart part;
  final List<Month> months;

  const DayPart(this.part, {super.key, required this.months});

  @override
  Widget build(BuildContext context) => Labelled(
    part: part,
    child: Row(
      spacing: 12,
      children: [
        Expanded(
          child: Menu(
            label: '${part.label}, month',
            heading: '',
            picked: _month,
            options: [
              const MenuOption(value: '', label: 'Month'),
              for (final (index, month) in months.indexed) MenuOption(value: _two(index + 1), label: month.name),
            ],
            onPicked: _pickMonth,
          ),
        ),
        Expanded(
          child: Menu(
            label: '${part.label}, day',
            heading: '',
            picked: _day,
            options: [
              const MenuOption(value: '', label: 'Day'),
              for (var day = 1; day <= _daysIn(_month); day++) MenuOption(value: _two(day), label: '$day'),
            ],
            onPicked: _pickDay,
          ),
        ),
      ],
    ),
  );

  String get _month => part.text.split('-').first;

  String get _day => switch (part.text.split('-')) {
    [_, final day] => day,
    _ => '',
  };

  int _daysIn(String month) => switch (int.tryParse(month)) {
    final int number when number >= 1 && number <= months.length => months[number - 1].days,
    _ => 0,
  };

  void _pickMonth(String month) {
    final day = (int.tryParse(_day) ?? 0) <= _daysIn(month) ? _day : '';
    part.change(month.isEmpty ? '' : '$month-$day');
  }

  void _pickDay(String day) {
    if (_month.isNotEmpty) part.change('$_month-$day');
  }

  String _two(int number) => '$number'.padLeft(2, '0');
}
