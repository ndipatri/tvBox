import 'dart:async';
import 'dart:typed_data';

import '../../box/domain/box.dart';
import '../../box/domain/clock.dart';

enum Wanting { form, list }

sealed class PictureEvent {
  BoxPath get path;
}

final class PictureCame implements PictureEvent {
  @override
  final BoxPath path;
  final Uint8List bytes;

  const PictureCame({required this.path, required this.bytes});
}

final class PictureMissed implements PictureEvent {
  @override
  final BoxPath path;

  const PictureMissed(this.path);
}

final class PicturesHub {
  static const _busyWait = Duration(milliseconds: 1500);

  final Box _box;
  final Clock _clock;
  final StreamController<PictureEvent> _events = StreamController<PictureEvent>.broadcast(sync: true);
  final List<({BoxPath path, Wanting by})> _waiting = [];
  bool _making = false;

  PicturesHub({required this._box, required this._clock});

  Stream<PictureEvent> get events => _events.stream;

  Future<void> show(BoxPath path) async => _tell(path, await _box.picture(path));

  void want(BoxPath path, Wanting by) {
    _waiting.add((path: path, by: by));
    unawaited(_make());
  }

  void leave(BoxPath path, Wanting by) => _waiting.remove((path: path, by: by));

  Future<void> _make() async {
    if (_making) return;
    _making = true;
    while (_waiting.isNotEmpty) {
      final next = _waiting.firstWhere((one) => one.by == Wanting.form, orElse: () => _waiting.first);
      _waiting.removeWhere((one) => one.path == next.path);
      _tell(next.path, await _patiently(next.path));
    }
    _making = false;
  }

  Future<PictureAnswer> _patiently(BoxPath path) async {
    final answer = await _box.picture(path);
    if (answer is! PictureBusy) return answer;
    final waited = Completer<void>();
    _clock.after(_busyWait, waited.complete);
    await waited.future;
    return _box.picture(path);
  }

  void _tell(BoxPath path, PictureAnswer answer) => _events.add(switch (answer) {
    PictureGiven(:final bytes) => PictureCame(path: path, bytes: bytes),
    PictureBusy() || PictureGone() => PictureMissed(path),
  });
}
