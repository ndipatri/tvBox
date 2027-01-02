import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../box/domain/phone_page.dart';
import '../../box/domain/surface_message.dart';
import '../domain/conversation_event.dart';
import '../domain/conversation_hub.dart';
import '../domain/talk.dart';

sealed class TalkState {}

final class NotRead implements TalkState {
  const NotRead();
}

final class TalkOpen implements TalkState {
  final Talk talk;

  const TalkOpen(this.talk);
}

final class ConversationNotifier extends ChangeNotifier {
  final ConversationHub _hub;
  final StreamController<News> _news = StreamController<News>.broadcast(sync: true);
  final StreamController<String> _taken = StreamController<String>.broadcast(sync: true);
  final StreamController<String> _put = StreamController<String>.broadcast(sync: true);
  late final StreamSubscription<ConversationEvent> _listening;
  TalkState _state = const NotRead();
  Set<Work> _working = const {};
  QuestionId _ripe = const QuestionId('');
  bool _isAnswerComing = false;

  ConversationNotifier(this._hub) {
    _listening = _hub.events.listen(_changed);
  }

  TalkState get state => _state;

  Stream<News> get news => _news.stream;

  Stream<String> get taken => _taken.stream;

  Stream<String> get put => _put.stream;

  String get typed => _hub.typed;

  bool get canAsk => switch (_state) {
    TalkOpen(:final talk) => !_working.contains(Work.ask) && !talk.isDoing && !talk.full,
    NotRead() => false,
  };

  bool get canAskSuggestion => canAsk && !_isAnswerComing;

  List<Suggestion> get firstSuggestions => switch (_state) {
    TalkOpen(:final talk) when canAskSuggestion && talk.messages.isEmpty && talk.form is NoForm && _hub.typed.isEmpty => talk.suggestions,
    _ => const [],
  };

  List<Suggestion> get nextSuggestions => switch (_state) {
    TalkOpen(talk: Talk(messages: [_, ...], form: NoForm(), question: NoQuestion(), full: false, :final suggestions))
        when _hub.typed.isEmpty || _working.contains(Work.ask) =>
      suggestions,
    _ => const [],
  };

  bool get canStartAgain => !_working.contains(Work.again);

  bool get canAnswer => switch (_state) {
    TalkOpen(talk: Talk(question: OpenQuestion(:final id))) => id == _ripe && !_working.contains(Work.answer),
    _ => false,
  };

  bool canTapList({required bool plays}) => switch (_state) {
    TalkOpen(:final talk) => !_working.contains(Work.list) && talk.form is NoForm && !talk.isDoing && (!talk.full || plays),
    NotRead() => false,
  };

  void holdTyped(String words) => _hub.holdTyped(words);

  Copying copy(String words) => _hub.copy(words);

  Future<void> ask(String words) => _hub.ask(words);

  Future<void> askSuggestion(Suggestion suggestion) => _hub.askSuggestion(suggestion);

  Future<void> tapList(SurfaceId list, PartId button) => _hub.tapList(list, button);

  Future<void> answer(QuestionId question, Reply reply) => _hub.answer(question, reply);

  Future<void> startAgain() => _hub.startAgain();

  @override
  void dispose() {
    unawaited(_listening.cancel());
    unawaited(_news.close());
    unawaited(_taken.close());
    unawaited(_put.close());
    super.dispose();
  }

  void _changed(ConversationEvent event) {
    switch (event) {
      case NoTalk():
        _state = const NotRead();
      case TalkRead(:final talk):
        _state = TalkOpen(talk);
        _isAnswerComing = false;
      case QuestionCanBeAnswered(:final id):
        _ripe = id;
      case WorkChanged(:final now):
        _working = now;
      case WordsTaken(:final words):
        _isAnswerComing = true;
        _taken.add(words);
      case WordsPut(:final words):
        return _put.add(words);
      case TypingChanged() || TapRefused():
        break;
    }
    notifyListeners();
    if (event case TalkRead(:final news)) _news.add(news);
    if (event is TapRefused) _news.add(News.words);
  }
}
