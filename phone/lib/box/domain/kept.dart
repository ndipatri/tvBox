enum KeptName { pass, form, words, suggested, version, edit }

sealed class KeptText {}

final class Held implements KeptText {
  final String text;

  const Held(this.text);
}

final class NothingHeld implements KeptText {
  const NothingHeld();
}

abstract interface class Kept {
  KeptText read(KeptName name);
  void keep(KeptName name, String text);
  void forget(KeptName name);
}
