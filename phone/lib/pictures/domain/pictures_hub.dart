import 'dart:async';
import 'dart:typed_data';

import '../../box/domain/box.dart';
import '../../box/domain/clock.dart';
import '../../conversation/domain/conversation_event.dart';
import '../../conversation/domain/conversation_hub.dart';
import '../../conversation/domain/talk.dart';

enum Wanting { form, list }

sealed class PictureEvent {}

final class PicturesForgotten implements PictureEvent {
  const PicturesForgotten();
}

final class PictureCame implements PictureEvent {
  final BoxPath path;
  final Uint8List bytes;

  const PictureCame({required this.path, required this.bytes});
}

final class PictureMissed implements PictureEvent {
  final BoxPath path;

  const PictureMissed(this.path);
}

final class PicturesHub {
  static const _busyWait = Duration(milliseconds: 1500);

  final Box _box;
  final Clock _clock;
  final ConversationHub _conversation;
  final StreamController<PictureEvent> _events = StreamController<PictureEvent>.broadcast(sync: true);
  final List<({BoxPath path, Wanting by})> _waiting = [];
  final Set<BoxPath> _missed = {};
  bool _making = false;
  TalkId _talk = const TalkId('');

  PicturesHub({required this._box, required this._clock, required this._conversation});

  Stream<PictureEvent> get events => _events.stream;

  void start() => _conversation.events.listen(_heard);

  Future<void> show(BoxPath path) async {
    final talk = _talk;
    final answer = await _box.picture(path);
    if (answer is! PictureGiven && talk == _talk) _missed.add(path);
    _tell(path, answer);
  }

  void want(BoxPath path, Wanting by) {
    _waiting.add((path: path, by: by));
    unawaited(_make());
  }

  void leave(BoxPath path, Wanting by) => _waiting.remove((path: path, by: by));

  void _heard(ConversationEvent event) {
    switch (event) {
      case NoTalk():
        _forget(const TalkId(''));
      case TalkRead(:final talk) when talk.id != _talk:
        _forget(talk.id);
      case TalkRead(:final talk) when !talk.isDoing:
        _askAgain();
      case TalkRead() || QuestionCanBeAnswered() || WorkChanged() || WordsTaken() || WordsPut() || TypingChanged() || TapRefused():
        return;
    }
  }

  void _askAgain() {
    final again = [..._missed];
    _missed.clear();
    again.map(show).forEach(unawaited);
  }

  void _forget(TalkId next) {
    _talk = next;
    _missed.clear();
    _events.add(const PicturesForgotten());
  }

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
