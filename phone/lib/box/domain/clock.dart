abstract interface class Alarm {
  void cancel();
}

final class NoAlarm implements Alarm {
  const NoAlarm();

  @override
  void cancel() {}
}

abstract interface class Clock {
  DateTime now();
  Alarm after(Duration wait, void Function() work);
}
