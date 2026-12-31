import 'dart:async';

import 'package:flutter/foundation.dart';

import '../domain/notices_hub.dart';

final class NoticesNotifier extends ChangeNotifier {
  late final StreamSubscription<Notice> _listening;
  Notice _notice = const Quiet();

  NoticesNotifier(NoticesHub hub) {
    _listening = hub.notices.listen(_changed);
  }

  Notice get notice => _notice;

  @override
  void dispose() {
    unawaited(_listening.cancel());
    super.dispose();
  }

  void _changed(Notice notice) {
    _notice = notice;
    notifyListeners();
  }
}
