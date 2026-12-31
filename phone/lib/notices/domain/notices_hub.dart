import 'dart:async';

sealed class Notice {}

final class Quiet implements Notice {
  const Quiet();
}

final class Told implements Notice {
  final String words;

  const Told(this.words);
}

final class WentWrong implements Notice {
  final String words;

  const WentWrong(this.words);
}

final class NoticesHub {
  final StreamController<Notice> _notices = StreamController<Notice>.broadcast(sync: true);

  Stream<Notice> get notices => _notices.stream;

  void quiet() => _notices.add(const Quiet());

  void say(String words) => _notices.add(Told(words));

  void wrong(String words) => _notices.add(WentWrong(words));
}
