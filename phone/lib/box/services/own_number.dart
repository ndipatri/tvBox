import 'dart:math';

import '../domain/kept.dart';

final class OwnNumber {
  static final RegExp _shape = RegExp(r'^[0-9a-f]{64}$');
  static const _bytes = 32;

  final Kept _kept;

  const OwnNumber(this._kept);

  String read() => switch (_kept.read(KeptName.pass)) {
    Held(:final text) when _shape.hasMatch(text) => text,
    _ => _made(),
  };

  String _made() {
    final random = Random.secure();
    final number = List.generate(_bytes, (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
    _kept.keep(KeptName.pass, number);
    return number;
  }
}
