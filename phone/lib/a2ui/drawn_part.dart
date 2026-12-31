import 'package:flutter/widgets.dart';

import '../box/domain/surface_message.dart';

typedef PartBuilder = Widget Function(DrawnPart part);

final class DrawnPart {
  final Part part;
  final Object? value;
  final String wrong;
  final bool off;
  final void Function(Object? value) change;
  final void Function() tap;

  const DrawnPart({required this.part, required this.value, required this.wrong, required this.off, required this.change, required this.tap});

  PartId get id => part.id;

  String get label => part.label;

  String get text => switch (value) {
    final String text => text,
    _ => '',
  };

  List<String> get picked => switch (value) {
    final List<Object?> list => [...list.whereType<String>()],
    _ => const [],
  };
}

final class PartSurroundings {
  final Part Function(PartId id) partOf;
  final void Function(PartId id, BuildContext context) seen;
  final bool Function(PartId id) offNow;

  const PartSurroundings({required this.partOf, required this.seen, required this.offNow});
}
