import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../box/domain/box.dart';
import '../domain/pictures_hub.dart';

sealed class Shown {}

final class NotYet implements Shown {
  const NotYet();
}

final class There implements Shown {
  final Uint8List bytes;

  const There(this.bytes);
}

final class PicturesNotifier extends ChangeNotifier {
  final PicturesHub _hub;
  final Map<BoxPath, There> _there = {};
  final Set<BoxPath> _asked = {};
  late final StreamSubscription<PictureEvent> _listening;

  PicturesNotifier(this._hub) {
    _listening = _hub.events.listen(_changed);
  }

  Shown shown(BoxPath path) => _there[path] ?? const NotYet();

  void show(BoxPath path) {
    if (_asked.add(path)) unawaited(_hub.show(path));
  }

  void want(BoxPath path, Wanting by) {
    if (!_there.containsKey(path)) _hub.want(path, by);
  }

  void leave(BoxPath path, Wanting by) => _hub.leave(path, by);

  @override
  void dispose() {
    unawaited(_listening.cancel());
    super.dispose();
  }

  void _changed(PictureEvent event) {
    switch (event) {
      case PictureCame(:final path, :final bytes):
        _there[path] = There(bytes);
        notifyListeners();
      case PictureMissed(:final path):
        _asked.remove(path);
      case PicturesForgotten():
        _there.clear();
        _asked.clear();
        notifyListeners();
    }
  }
}
