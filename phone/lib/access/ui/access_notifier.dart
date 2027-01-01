import 'dart:async';

import 'package:flutter/foundation.dart';

import '../domain/access_event.dart';
import '../domain/access_hub.dart';
import '../domain/company.dart';

final class AccessNotifier extends ChangeNotifier {
  final AccessHub _hub;
  late final StreamSubscription<AccessEvent> _listening;
  Place _place = const Opening();
  bool _working = false;

  AccessNotifier(this._hub) {
    _listening = _hub.events.listen(_changed);
  }

  Place get place => _place;

  bool get working => _working;

  Future<void> setUp(Choices choices) => _hub.setUp(choices);

  Future<void> takeOff() => _hub.takeOff();

  void openSettings(Settings settings) => _hub.openSettings(settings);

  Future<void> leaveSettings() => _hub.leaveSettings();

  void open(Uri address) => _hub.open(address);

  @override
  void dispose() {
    unawaited(_listening.cancel());
    super.dispose();
  }

  void _changed(AccessEvent event) {
    switch (event) {
      case Working(:final now):
        _working = now;
      case final Place place:
        _place = place;
    }
    notifyListeners();
  }
}
