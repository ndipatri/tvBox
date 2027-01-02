import 'package:a2ui_core/a2ui_core.dart' hide Action;
import 'package:a2ui_flutter/a2ui_flutter.dart';
import 'package:a2ui_flutter/basic_catalog.dart';
import 'package:flutter/semantics.dart';
import 'package:json_schema_builder/json_schema_builder.dart' show Schema;
import 'package:material_ui/material_ui.dart';

import '../box/domain/json.dart';
import '../box/domain/surface_message.dart' show PartId;
import 'drawn_part.dart';

const neverFunction = 'never';
const _mostShown = 6;
const _words = {r'$ref': r'common_types.json#/$defs/DynamicString'};
const _wordsList = {r'$ref': r'common_types.json#/$defs/DynamicStringList'};
const _text = {'type': 'string'};
const _number = {'type': 'number'};
const _flag = {'type': 'boolean'};
const _options = {
  'type': 'array',
  'items': {
    'type': 'object',
    'properties': {'label': _text, 'value': _text},
  },
};

typedef _Node = ComponentNode<ComponentImplementation>;

CatalogImplementation catalogOf(String id, List<ComponentImplementation> parts) =>
    CatalogImplementation(id: id, components: parts, functions: [_Never()], protocolVersion: A2uiProtocolVersion.v1_0);

List<ComponentImplementation> partsWith(Map<String, PartBuilder> ours, PartSurroundings around, {required double gap}) => [
  for (final part in [
    _drawn(BasicComponents.column, _column(gap)),
    BasicComponents.card,
    BasicComponents.divider,
    BasicComponents.list,
    _drawn(BasicComponents.checkBox, _marked(BasicComponents.checkBox)),
    _drawn(BasicComponents.text, _buildText),
    _drawn(BasicComponents.row, _row(around)),
    _drawn(BasicComponents.button, _mineOr(ours, around, BasicComponents.button)),
    _drawn(BasicComponents.choicePicker, _choice(ours, around)),
    for (final google in [BasicComponents.image, BasicComponents.textField, BasicComponents.slider, BasicComponents.dateTimeInput])
      _drawn(google, _mineOr(ours, around, google)),
    for (final MapEntry(key: name, value: properties) in _more.entries)
      if (ours[name] case final PartBuilder build) ComponentImplementation(name: name, schema: _schemaOf(name, properties), builder: _mine(build, around)),
  ])
    _drawn(part, _noticed(part.builder, around)),
];

const Map<String, Json> _more = {
  'SecretField': {'value': _words},
  'DayPicker': {'value': _words},
  'PhotoPicker': {'value': _words},
  'FilePicker': {'value': _wordsList},
  'MediaPicker': {'value': _wordsList, 'options': _options, 'playlist': _text, 'only': _text},
  'PicturePicker': {'value': _words, 'options': _options, 'takes': _text, 'now': _text, 'shape': _number, 'mover': _text, 'middle': _number, 'reads': _flag},
};

Schema _schemaOf(String name, Json properties) => Schema.fromMap({
  'type': 'object',
  'allOf': [
    {r'$ref': r'common_types.json#/$defs/Checkable'},
    {
      'type': 'object',
      'properties': {
        'component': {'const': name},
        'label': _words,
        ...properties,
      },
      'required': ['component', 'label', 'value'],
    },
  ],
});

ComponentImplementation _drawn(ComponentImplementation part, ComponentWidgetBuilder builder) =>
    ComponentImplementation(name: part.name, schema: part.schema, builder: builder);

ComponentWidgetBuilder _noticed(ComponentWidgetBuilder build, PartSurroundings around) => (context, node, props, child) {
  around.seen(PartId(node.componentId), context);
  return build(context, node, props, child);
};

ComponentWidgetBuilder _marked(ComponentImplementation google) =>
    (context, node, props, child) => MarkedPart(wrong: props.validationErrors.firstOrNull ?? '', child: google.builder(context, node, props, child));

ComponentWidgetBuilder _mine(PartBuilder build, PartSurroundings around) => (context, node, props, child) {
  final id = PartId(node.componentId);
  final off = around.offNow(id);
  return KeyedSubtree(
    key: ValueKey(id),
    child: build(
      DrawnPart(
        part: around.partOf(id),
        value: props.value('value'),
        wrong: off ? '' : props.validationErrors.firstOrNull ?? '',
        off: off,
        change: (value) => props.writable('value')?.set(value),
        tap: () => props.action('action')?.call(),
      ),
    ),
  );
};

ComponentWidgetBuilder _mineOr(Map<String, PartBuilder> ours, PartSurroundings around, ComponentImplementation google) => switch (ours[google.name]) {
  final PartBuilder build => _mine(build, around),
  null => google.builder,
};

ComponentWidgetBuilder _choice(Map<String, PartBuilder> ours, PartSurroundings around) {
  final google = _marked(BasicComponents.choicePicker);
  final menu = _mineOr(ours, around, BasicComponents.choicePicker);
  return (context, node, props, child) {
    final part = around.partOf(PartId(node.componentId));
    final several = part.value.text('variant') == 'multipleSelection';
    final needed = part.value.maps('@checks').any((check) => check.inside('condition').text('@call') == 'required');
    final few = part.value.maps('options').length <= _mostShown;
    return several || (needed && few) ? google(context, node, props, child) : menu(context, node, props, child);
  };
}

Widget _buildText(BuildContext context, _Node node, ComponentProps props, ChildWidgetBuilder child) => Semantics(
  container: true,
  child: Text(
    props.string('text') ?? '',
    style: props.string('variant') == 'caption' ? Theme.of(context).textTheme.bodySmall : Theme.of(context).textTheme.bodyMedium,
  ),
);

ComponentWidgetBuilder _column(double gap) =>
    (context, node, props, child) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      spacing: gap,
      children: [...props.children('children').map(child)],
    );

ComponentWidgetBuilder _row(PartSurroundings around) => (context, node, props, child) {
  final parts = props.children('children');
  final widgets = [...parts.map(child)];
  if (parts.isNotEmpty && parts.first.type == 'Button') return Wrap(spacing: 8, runSpacing: 8, children: widgets);
  if (props.string('justify') == 'spaceBetween') {
    return _NoteTheme(
      child: Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: widgets),
    );
  }
  bool isSmall(int index) => around.partOf(PartId(parts[index].componentId)).value.text('variant') == 'smallFeature';
  return Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 12,
    children: [for (final (index, widget) in widgets.indexed) isSmall(index) ? SizedBox(width: 60, child: widget) : Expanded(child: widget)],
  );
};

final class _NoteTheme extends StatelessWidget {
  final Widget child;

  const _NoteTheme({required this.child});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final note = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.primary);
    return Theme(
      data: theme.copyWith(textTheme: theme.textTheme.copyWith(bodySmall: note)),
      child: child,
    );
  }
}

final class MarkedPart extends StatelessWidget {
  final String wrong;
  final Widget child;

  const MarkedPart({super.key, required this.wrong, required this.child});

  @override
  Widget build(BuildContext context) =>
      Semantics(validationResult: wrong.isEmpty ? SemanticsValidationResult.none : SemanticsValidationResult.invalid, child: child);
}

final class _Never extends FunctionImplementation {
  _Never() : super(name: neverFunction, argumentSchema: Schema.fromMap(const {'type': 'object'}), returnType: A2uiReturnType.boolean);

  @override
  Object? execute(Map<String, Object?> args, DataContext context, [CancellationSignal? cancellationSignal]) => false;
}
