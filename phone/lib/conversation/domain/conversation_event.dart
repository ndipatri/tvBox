import 'talk.dart';

enum Work { ask, list, answer, again, edit }

enum News { nothing, words, list, form }

sealed class ConversationEvent {}

final class NoTalk implements ConversationEvent {
  const NoTalk();
}

final class TalkRead implements ConversationEvent {
  final Talk talk;
  final News news;

  const TalkRead({required this.talk, required this.news});
}

final class QuestionCanBeAnswered implements ConversationEvent {
  final QuestionId id;

  const QuestionCanBeAnswered(this.id);
}

final class WorkChanged implements ConversationEvent {
  final Set<Work> now;

  const WorkChanged(this.now);
}

final class WordsTaken implements ConversationEvent {
  final String words;

  const WordsTaken(this.words);
}

final class TapRefused implements ConversationEvent {
  const TapRefused();
}
