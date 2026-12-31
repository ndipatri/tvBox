typedef Json = Map<String, Object?>;

extension ReadingJson on Json {
  String text(String name) => switch (this[name]) {
    final String text => text,
    _ => '',
  };

  bool flag(String name) => this[name] == true;

  num number(String name) => switch (this[name]) {
    final num number => number,
    _ => 0,
  };

  Json inside(String name) => switch (this[name]) {
    final Map<Object?, Object?> map => map.cast<String, Object?>(),
    _ => const {},
  };

  List<Json> maps(String name) => switch (this[name]) {
    final List<Object?> list => [
      for (final item in list)
        if (item case final Map<Object?, Object?> map) map.cast<String, Object?>(),
    ],
    _ => const [],
  };

  List<String> texts(String name) => switch (this[name]) {
    final List<Object?> list => [...list.whereType<String>()],
    _ => const [],
  };
}
