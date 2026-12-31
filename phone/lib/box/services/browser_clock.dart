import 'dart:async';

import '../domain/clock.dart';

final class BrowserClock implements Clock {
  const BrowserClock();

  @override
  DateTime now() => DateTime.now();

  @override
  Alarm after(Duration wait, void Function() work) => _TimerAlarm(Timer(wait, work));
}

final class _TimerAlarm implements Alarm {
  final Timer _timer;

  const _TimerAlarm(this._timer);

  @override
  void cancel() => _timer.cancel();
}
