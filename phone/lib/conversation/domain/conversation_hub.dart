import 'dart:async';

import '../../access/domain/access_event.dart';
import '../../access/domain/access_hub.dart';
import '../../box/domain/box.dart';
import '../../box/domain/clock.dart';
import '../../box/domain/kept.dart';
import '../../box/domain/phone_page.dart';
import '../../box/domain/surface_message.dart';
import '../../notices/domain/notices_hub.dart';
import 'conversation_event.dart';
import 'talk.dart';

final class ConversationHub {
  static const _whileDoing = Duration(seconds: 1);
  static const _whenLost = Duration(seconds: 5);
  static const _untilRead = Duration(milliseconds: 1200);

  final Box _box;
  final Kept _kept;
  final Clock _clock;
  final PhonePage _page;
  final AccessHub _access;
  final NoticesHub _notices;
  final StreamController<ConversationEvent> _events = StreamController<ConversationEvent>.broadcast(sync: true);
  final Set<Work> _working = {};
  Alarm _next = const NoAlarm();
  int _reads = 0;
  bool _inside = false;
  bool _lost = false;
  ({TalkId id, int messages}) _seen = (id: const TalkId(''), messages: 0);
  QuestionId _question = const QuestionId('');
  SurfaceId _form = const SurfaceId('');

  ConversationHub({required this._box, required this._kept, required this._clock, required this._page, required this._access, required this._notices});

  Stream<ConversationEvent> get events => _events.stream;

  String get typed => switch (_kept.read(KeptName.words)) {
    Held(:final text) => text,
    NothingHeld() => '',
  };

  void start() {
    _wants(_page.askedFirst);
    _page.asked.listen(_askedFor);
    _access.events.listen(_moved);
    _page.returns.listen(_cameBack);
  }

  void holdTyped(String words) {
    if (words != _suggested) _kept.forget(KeptName.suggested);
    _holdWords(words);
  }

  Copying copy(String words) => _page.copy(words);

  Future<void> read() async {
    _next.cancel();
    final mine = ++_reads;
    final answer = await _box.read(const BoxPath('/api/chat/talk'));
    if (mine != _reads || !_inside) return;
    switch (answer) {
      case Refused(status: 403):
        await _access.begin();
      case Trouble(:final words):
        _lost = true;
        _notices.wrong(words);
        _next = _clock.after(_whenLost, read);
      case Given(:final value):
        final talk = Talk.fromMap(value);
        _show(talk);
        if (talk.isDoing) _next = _clock.after(_whileDoing, read);
        await _found();
    }
  }

  Future<void> askSuggestion(Suggestion suggestion) async {
    if (_working.contains(Work.ask) || typed.isNotEmpty) return;
    _kept.keep(KeptName.suggested, suggestion.value);
    _holdWords(suggestion.value);
    _events.add(WordsPut(suggestion.value));
    await ask(suggestion.value);
  }

  Future<void> ask(String words) => _once(Work.ask, () async {
    final answer = await _box.send(const BoxPath('/api/chat/ask'), {'text': words, if (words == _suggested) 'suggested': true});
    if (answer is Given) {
      if (typed == words) holdTyped('');
      _events.add(WordsTaken(words));
    }
    return answer;
  });

  Future<void> tapList(SurfaceId list, PartId button) async {
    final answer = await _once(Work.list, () => _box.send(const BoxPath('/api/chat/tap'), {'id': list.value, 'button': button.value}));
    if (answer is Trouble) _events.add(const TapRefused());
  }

  Future<void> answer(QuestionId question, Reply reply) => _once(
    Work.answer,
    () => _box.send(const BoxPath('/api/chat/answer'), {'id': question.value, 'yes': reply != Reply.no, if (reply == Reply.both) 'uploads': true}),
  );

  Future<void> startAgain() => _once(Work.again, () => _box.send(const BoxPath('/api/chat/again'), const {}));

  String get _suggested => switch (_kept.read(KeptName.suggested)) {
    Held(:final text) => text,
    NothingHeld() => '',
  };

  void _holdWords(String words) {
    final had = typed.isNotEmpty;
    words.isEmpty ? _kept.forget(KeptName.words) : _kept.keep(KeptName.words, words);
    if (had != words.isNotEmpty) _events.add(const TypingChanged());
  }

  Future<BoxAnswer> _once(Work work, Future<BoxAnswer> Function() does) async {
    if (!_working.add(work)) return const Given({});
    _events.add(WorkChanged(Set.unmodifiable(_working)));
    _notices.quiet();
    try {
      final answer = await does();
      if (answer case Refused(status: 403, :final words)) {
        await _access.begin();
        _notices.wrong(words);
        return answer;
      }
      if (answer case Trouble(:final words)) _notices.wrong(words);
      if (answer is Given || work == Work.list || work == Work.answer) await read();
      return answer;
    } finally {
      _working.remove(work);
      _events.add(WorkChanged(Set.unmodifiable(_working)));
    }
  }

  Future<void> _enter() async {
    await read();
    await _openWanted();
  }

  void _askedFor(PageName page) {
    _wants(page);
    if (_inside) unawaited(_openWanted());
  }

  void _wants(PageName page) {
    if (page.value.isNotEmpty) _kept.keep(KeptName.edit, page.value);
  }

  Future<void> _openWanted() async {
    if (!_inside || _working.contains(Work.edit)) return;
    if (_kept.read(KeptName.edit) case Held(text: final page)) {
      switch (await _once(Work.edit, () => _box.send(const BoxPath('/api/chat/edit'), {'page': page}))) {
        case Refused(status: 503) || OutOfReach():
          _clock.after(_whenLost, _openWanted);
        case Refused(status: 403):
          return;
        case Given() || Refused():
          _kept.forget(KeptName.edit);
      }
    }
  }

  void _show(Talk talk) {
    final had = talk.id == _seen.id ? _seen.messages : 0;
    final more = talk.messages.length > had;
    _seen = (id: talk.id, messages: talk.messages.length);
    final form = switch (talk.form) {
      BoxForm(:final message) => message.id,
      NoForm() => const SurfaceId(''),
    };
    final newForm = form != _form;
    _form = form;
    final news = switch (talk) {
      Talk(form: BoxForm()) => newForm ? News.form : News.nothing,
      Talk(endsInList: true) => more ? News.list : News.nothing,
      Talk(question: OpenQuestion()) => News.words,
      _ => more ? News.words : News.nothing,
    };
    _events.add(TalkRead(talk: talk, news: news));
    _ripen(talk.question);
  }

  void _ripen(Question question) {
    final id = switch (question) {
      OpenQuestion(:final id) => id,
      NoQuestion() => const QuestionId(''),
    };
    if (id == _question) return;
    _question = id;
    if (question is NoQuestion) return;
    _clock.after(_untilRead, () {
      if (id == _question) _events.add(QuestionCanBeAnswered(id));
    });
  }

  Future<void> _found() async {
    if (!_lost) return;
    _lost = false;
    _notices.quiet();
    await _access.lookAtVersion();
  }

  void _moved(AccessEvent event) {
    switch (event) {
      case Inside():
        _inside = true;
        unawaited(_enter());
      case ChangingSettings():
        _stop();
      case Opening() || FirstSetUp():
        _stop();
        _question = const QuestionId('');
        _events.add(const NoTalk());
      case Working():
        return;
    }
  }

  void _stop() {
    _inside = false;
    _reads += 1;
    _seen = (id: const TalkId(''), messages: 0);
    _form = const SurfaceId('');
    _next.cancel();
  }

  void _cameBack(void _) {
    if (_inside) unawaited(read());
  }
}
