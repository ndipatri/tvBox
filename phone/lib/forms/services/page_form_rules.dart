import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import '../../box/domain/json.dart';
import '../../box/domain/surface_message.dart';
import '../domain/form_rules.dart';

@JS('tvboxForm')
external JSObject get _form;

@JS('Date')
extension type _Date._(JSObject _) implements JSObject {
  external factory _Date(int milliseconds);
}

final class PageFormRules implements FormRules {
  const PageFormRules();

  @override
  List<Month> get months => switch (_form['MONTHS'].dartify()) {
    final List<Object?> all => [
      for (final month in all)
        if (month case [final String name, final num days]) Month(name: name, days: days.toInt()),
    ],
    _ => const [],
  };

  @override
  int get mostFiles => switch (_form['MOST_FILES'].dartify()) {
    final num most => most.toInt(),
    _ => 0,
  };

  @override
  bool hasValue(Part part) => _pathOf(part).isNotEmpty;

  @override
  Object? startOf(Part part, Json data) {
    final start = _call('at', [data.jsify(), _pathOf(part).toJS]);
    return part.kind == 'TextField' ? _typed(start) : start;
  }

  @override
  Object? valueOf(Part part, Object? held) => part.kind == 'TextField' ? _call('valueOf', [part.value.jsify(), held.jsify()]) : held;

  @override
  String wrongWith(Part part, Object? value) => _words(_call('wrongWith', [part.value.jsify(), value.jsify()]));

  @override
  List<PartId> sendsOf(SurfaceMessage form, PartId button) => switch (_call('sendsOf', [_partsOf(form), button.value.toJS])) {
    final List<Object?> parts => [
      for (final part in parts)
        if (part case final Map<Object?, Object?> map) PartId(map.cast<String, Object?>().text('id')),
    ],
    _ => const [],
  };

  @override
  Json tapped(SurfaceMessage form, PartId button, Map<PartId, Object?> values, DateTime when) => switch (_call('tapped', [
    form.id.value.toJS,
    _partsOf(form),
    button.value.toJS,
    {for (final MapEntry(:key, :value) in values.entries) key.value: value}.jsify(),
    _Date(when.millisecondsSinceEpoch),
  ])) {
    final Map<Object?, Object?> map => map.cast<String, Object?>(),
    _ => const {},
  };

  @override
  MediaKind kindOf(String name) => switch (_call('kindOf', [name.toJS])) {
    'photo' => MediaKind.photo,
    'video' => MediaKind.video,
    _ => MediaKind.other,
  };

  @override
  String fileWrong(String name, int bytes) => _words(_call('fileWrong', [name.toJS, bytes.toJS]));

  JSAny? _partsOf(SurfaceMessage form) => [for (final part in form.parts) part.value].jsify();

  String _pathOf(Part part) => _words(_call('pathOf', [part.value.jsify()]));

  String _typed(Object? start) => switch (start) {
    final num number when number == number.roundToDouble() => '${number.toInt()}',
    null => '',
    _ => '$start',
  };

  String _words(Object? words) => switch (words) {
    final String words => words,
    _ => '',
  };

  Object? _call(String name, List<JSAny?> given) => _form.callMethodVarArgs<JSAny?>(name.toJS, given).dartify();
}
