import 'dart:async';

import 'package:a2ui_core/a2ui_core.dart' hide Action;
import 'package:a2ui_flutter/a2ui_flutter.dart';
import 'package:material_ui/material_ui.dart';

import '../box/domain/json.dart';
import '../box/domain/surface_message.dart' show Part, PartId, SurfaceMessage;
import 'drawn_part.dart';
import 'parts.dart';

final class Drawn extends StatefulWidget {
  static const _wait = 'Wait until this is done.';

  final SurfaceMessage message;
  final Map<PartId, Object?> values;
  final Map<PartId, String> wrong;
  final Set<PartId> off;
  final Stream<PartId> looks;
  final Map<String, PartBuilder> parts;
  final String broken;
  final double gap;
  final void Function(PartId part, Object? value) onChanged;
  final void Function(PartId button) onTap;

  const Drawn({
    super.key,
    required this.message,
    required this.values,
    required this.wrong,
    required this.off,
    required this.looks,
    required this.parts,
    required this.broken,
    required this.gap,
    required this.onChanged,
    required this.onTap,
  });

  Map<PartId, String> get checks => {for (final part in off) part: _wait, ...wrong};

  @override
  State<Drawn> createState() => _DrawnState();
}

final class _DrawnState extends State<Drawn> {
  final Map<PartId, BuildContext> _where = {};
  final Map<PartId, Json> _drawnAs = {};
  final Map<PartId, String> _paths = {};
  final List<DataSubscription<Object?>> _values = [];
  late final MessageProcessor<ComponentImplementation> _processor = MessageProcessor<ComponentImplementation>(
    catalogs: [catalogOf(widget.message.catalog, partsWith(widget.parts, _surroundings, gap: widget.gap))],
    defaultVersion: A2uiProtocolVersion.v1_0,
    onError: _failed,
  );
  late final StreamSubscription<PartId> _looking;
  bool _broken = false;

  @override
  void initState() {
    super.initState();
    _looking = widget.looks.listen(_lookAt);
    _processor.model.onAction.subscribe(_tapped);
    _create();
  }

  @override
  void didUpdateWidget(Drawn old) {
    super.didUpdateWidget(old);
    _takeValues(old.values);
    final had = old.checks;
    final has = widget.checks;
    final changed = [
      for (final part in {...had.keys, ...has.keys})
        if (had[part] != has[part])
          if (_drawnAs[part] case final Json drawn) _checked(drawn, has[part] ?? ''),
    ];
    if (changed.isEmpty) return;
    _process({
      'version': widget.message.version,
      'updateComponents': {'surfaceId': widget.message.id.value, 'components': changed},
    });
  }

  @override
  void dispose() {
    unawaited(_looking.cancel());
    for (final value in _values) {
      value.unsubscribe();
    }
    _processor.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => switch (_surface) {
    final SurfaceModel<ComponentImplementation> surface when !_broken => A2uiSurface(surface: surface),
    _ => Text(widget.broken),
  };

  PartSurroundings get _surroundings => PartSurroundings(partOf: _partOf, seen: _seen, offNow: _isOff);

  SurfaceModel<ComponentImplementation>? get _surface => _processor.model.allSurfaces.where((one) => one.id == widget.message.id.value).firstOrNull;

  void _create() {
    final data = <String, Object?>{};
    for (final (index, part) in widget.message.parts.indexed) {
      final drawn = {...part.value}..remove('@checks');
      if (widget.values.containsKey(part.id)) {
        data['v$index'] = widget.values[part.id];
        _paths[part.id] = '/v$index';
        drawn['value'] = {'@path': '/v$index'};
      }
      if (part.eventName.isNotEmpty) {
        drawn['action'] = {
          'event': {'name': part.eventName, 'context': const <String, Object?>{}},
        };
      }
      _drawnAs[part.id] = drawn;
    }
    _process({
      'version': widget.message.version,
      'createSurface': {
        'surfaceId': widget.message.id.value,
        'catalogId': widget.message.catalog,
        'components': [for (final MapEntry(:key, :value) in _drawnAs.entries) _checked(value, widget.checks[key] ?? '')],
        if (data.isNotEmpty) 'dataModel': data,
      },
    });
    if (_surface case final SurfaceModel<ComponentImplementation> surface) {
      for (final MapEntry(key: part, value: path) in _paths.entries) {
        _values.add(surface.dataModel.subscribe<Object?>(path, (value) => widget.onChanged(part, value)));
      }
    }
  }

  void _takeValues(Map<PartId, Object?> had) {
    if (_surface case final SurfaceModel<ComponentImplementation> surface) {
      for (final MapEntry(key: part, value: path) in _paths.entries) {
        final value = widget.values[part];
        if (value is List || value == had[part] || value == surface.dataModel.get(path)) continue;
        surface.dataModel.set(path, value);
      }
    }
  }

  Json _checked(Json part, String words) => words.isEmpty
      ? part
      : {
          ...part,
          '@checks': [
            {
              'condition': {'@call': neverFunction, 'args': const <String, Object?>{}},
              'message': words,
            },
          ],
        };

  void _process(Json message) {
    try {
      _processor.processMessages(message);
    } on Object catch (error, stack) {
      _breaks(error, stack);
    }
  }

  void _breaks(Object error, StackTrace stack) {
    _broken = true;
    FlutterError.reportError(FlutterErrorDetails(exception: error, stack: stack, library: 'the chat'));
  }

  void _failed(A2uiRendererError error) {
    _breaks(error, StackTrace.current);
    if (mounted) unawaited(Future.microtask(_drawAgain));
  }

  void _drawAgain() {
    if (mounted) setState(() {});
  }

  void _tapped(A2uiRendererAction action) => widget.onTap(PartId(action.sourceComponentId));

  void _seen(PartId part, BuildContext context) => _where[part] = context;

  bool _isOff(PartId part) => widget.off.contains(part);

  Part _partOf(PartId id) => widget.message.parts.firstWhere((part) => part.id == id);

  void _lookAt(PartId part) {
    if (_where[part] case final BuildContext context when context.mounted) {
      unawaited(Scrollable.ensureVisible(context, alignment: 0.5));
    }
  }
}
