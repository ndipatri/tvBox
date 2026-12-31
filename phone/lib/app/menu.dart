import 'package:material_ui/material_ui.dart';

import 'look.dart';

final class MenuOption {
  final String value;
  final String label;

  const MenuOption({required this.value, required this.label});
}

final class Menu extends StatelessWidget {
  final String label;
  final String heading;
  final String picked;
  final List<MenuOption> options;
  final void Function(String value) onPicked;

  const Menu({super.key, required this.label, required this.heading, required this.picked, required this.options, required this.onPicked});

  @override
  Widget build(BuildContext context) => InputDecorator(
    decoration: InputDecoration(
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
      label: heading.isEmpty ? null : ExcludeSemantics(child: Text(heading)),
    ),
    child: DropdownButtonHideUnderline(
      child: Semantics(
        label: label,
        child: DropdownButton<String>(
          isExpanded: true,
          value: options.any((option) => option.value == picked) ? picked : options.first.value,
          style: context.letters.bodyMedium?.copyWith(color: context.colors.onSurface),
          dropdownColor: context.colors.surfaceContainerHighest,
          items: [for (final option in options) DropdownMenuItem(value: option.value, child: Text(option.label))],
          onChanged: _changed,
        ),
      ),
    ),
  );

  void _changed(String? value) {
    if (value case final String value) onPicked(value);
  }
}
