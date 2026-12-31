import 'package:material_ui/material_ui.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/menu.dart';
import '../../domain/day_of_year.dart';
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
            picked: _picked.month,
            options: [
              const MenuOption(value: '', label: 'Month'),
              for (final (index, month) in months.indexed) MenuOption(value: DayOfYear.twoDigits(index + 1), label: month.name),
            ],
            onPicked: _pickMonth,
          ),
        ),
        Expanded(
          child: Menu(
            label: '${part.label}, day',
            heading: '',
            picked: _picked.day,
            options: [
              const MenuOption(value: '', label: 'Day'),
              for (var day = 1; day <= DayOfYear.daysIn(_picked.month, months); day++) MenuOption(value: DayOfYear.twoDigits(day), label: '$day'),
            ],
            onPicked: _pickDay,
          ),
        ),
      ],
    ),
  );

  DayOfYear get _picked => DayOfYear.fromText(part.text);

  void _pickMonth(String month) => part.change(_picked.inMonth(month, months).toText());

  void _pickDay(String day) => part.change(_picked.on(day).toText());
}
