import '../../access/domain/company.dart';
import '../../box/domain/file_names.dart';
import '../../box/domain/json.dart';
import '../../box/domain/surface_message.dart';

extension type const TalkId(String value) {}

extension type const QuestionId(String value) {}

extension type const Suggestion(String value) {}

enum Reply { yes, both, no }

enum Speaker { you, box, ai }

final class BoxPictureRef {
  final String id;
  final int turned;

  const BoxPictureRef({required this.id, required this.turned});

  factory BoxPictureRef.fromMap(Json map) => BoxPictureRef(id: '${map['id']}', turned: map.number('turned').toInt());
}

sealed class Message {
  Speaker get who;
  String get text;
}

final class WordsMessage implements Message {
  @override
  final Speaker who;
  @override
  final String text;
  final List<BoxPictureRef> pictures;

  const WordsMessage({required this.who, required this.text, required this.pictures});
}

final class ListMessage implements Message {
  @override
  final Speaker who;
  @override
  final String text;
  final SurfaceMessage list;

  const ListMessage({required this.who, required this.text, required this.list});
}

Message messageFrom(Json map) {
  final who = Speaker.values.firstWhere((one) => one.name == map.text('who'), orElse: () => Speaker.box);
  return switch (map['list']) {
    final Map<Object?, Object?> list => ListMessage(who: who, text: map.text('text'), list: SurfaceMessage(list.cast<String, Object?>())),
    _ => WordsMessage(who: who, text: map.text('text'), pictures: List.unmodifiable(map.maps('pictures').map(BoxPictureRef.fromMap))),
  };
}

sealed class Question {}

final class NoQuestion implements Question {
  const NoQuestion();
}

final class OpenQuestion implements Question {
  final QuestionId id;
  final String words;
  final List<BoxPictureRef> pictures;
  final Answers answers;

  const OpenQuestion({required this.id, required this.words, required this.pictures, required this.answers});

  factory OpenQuestion.fromMap(Json map) => OpenQuestion(
    id: QuestionId(map.text('id')),
    words: map.text('words'),
    pictures: List.unmodifiable(map.maps('pictures').map(BoxPictureRef.fromMap)),
    answers: map.text('both').isEmpty ? const YesOrNo() : OnlyBothOrNo(only: map.text('only'), both: map.text('both')),
  );
}

sealed class Answers {}

final class YesOrNo implements Answers {
  const YesOrNo();
}

final class OnlyBothOrNo implements Answers {
  final String only;
  final String both;

  const OnlyBothOrNo({required this.only, required this.both});
}

final class BoxFile {
  final BoxFileName name;
  final PartId part;
  final PhoneFileName called;

  const BoxFile({required this.name, required this.part, required this.called});

  factory BoxFile.fromMap(Json map) => BoxFile(name: BoxFileName(map.text('name')), part: PartId(map.text('part')), called: PhoneFileName(map.text('called')));
}

sealed class AskedForm {}

final class NoForm implements AskedForm {
  const NoForm();
}

final class BoxForm implements AskedForm {
  final SurfaceMessage message;
  final List<BoxFile> picked;

  const BoxForm({required this.message, required this.picked});
}

final class Talk {
  final TalkId id;
  final List<Message> messages;
  final List<Suggestion> suggestions;
  final String doing;
  final Question question;
  final AskedForm form;
  final bool full;
  final String spent;
  final Settings settings;

  const Talk({
    required this.id,
    required this.messages,
    required this.suggestions,
    required this.doing,
    required this.question,
    required this.form,
    required this.full,
    required this.spent,
    required this.settings,
  });

  factory Talk.fromMap(Json map) => Talk(
    id: TalkId('${map['id']}'),
    messages: List.unmodifiable(map.maps('messages').map(messageFrom)),
    suggestions: switch (map['suggestions']) {
      final List<Object?> all => List.unmodifiable(all.whereType<String>().map(Suggestion.new)),
      _ => const [],
    },
    doing: map.text('doing'),
    question: map['asking'] == null ? const NoQuestion() : OpenQuestion.fromMap(map.inside('asking')),
    form: map['form'] == null
        ? const NoForm()
        : BoxForm(message: SurfaceMessage(map.inside('form')), picked: List.unmodifiable(map.maps('picked').map(BoxFile.fromMap))),
    full: map.flag('full'),
    spent: switch (map['today']) {
      final num today => 'About \$${today.toStringAsFixed(2)} of \$${map.number('limit').toStringAsFixed(2)} today · key …${map.text('key')}',
      _ => '',
    },
    settings: Settings(
      company: CompanyId(map.text('provider')),
      model: ModelId(map.text('model')),
      limit: Dollars(map.number('limit')),
      questions: QuestionCount(map.number('questions').toInt()),
    ),
  );

  bool get isDoing => doing.isNotEmpty;

  bool get endsInList => question is NoQuestion && messages.isNotEmpty && messages.last is ListMessage;
}
