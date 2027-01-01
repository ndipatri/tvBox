import '../../box/domain/json.dart';

extension type const CompanyId(String value) {}

extension type const ModelId(String value) {}

extension type const ApiKey(String value) {}

extension type const Dollars(num value) {
  factory Dollars.typed(String text) => switch (num.tryParse(text.trim().replaceFirst(',', '.'))) {
    final num number when number.isFinite => Dollars(number),
    _ => const Dollars(0),
  };
}

extension type const QuestionCount(int value) {
  factory QuestionCount.typed(String text) => QuestionCount(int.tryParse(text.trim()) ?? -1);
}

final class AiModel {
  final ModelId id;
  final String name;
  final String about;

  const AiModel({required this.id, required this.name, required this.about});

  factory AiModel.fromMap(Json map) => AiModel(id: ModelId(map.text('id')), name: map.text('name'), about: map.text('about'));
}

final class Company {
  final CompanyId id;
  final String name;
  final List<AiModel> models;
  final Uri keysPage;
  final Uri dataPage;
  final String limitHint;

  const Company({required this.id, required this.name, required this.models, required this.keysPage, required this.dataPage, required this.limitHint});

  factory Company.fromMap(Json map) => Company(
    id: CompanyId(map.text('id')),
    name: map.text('name'),
    models: List.unmodifiable(map.maps('models').map(AiModel.fromMap)),
    keysPage: Uri.parse(map.text('keysPage')),
    dataPage: Uri.parse(map.text('dataPage')),
    limitHint: map.text('limitHint'),
  );
}

final class Settings {
  final CompanyId company;
  final ModelId model;
  final Dollars limit;
  final QuestionCount questions;

  const Settings({required this.company, required this.model, required this.limit, required this.questions});
}

final class Choices {
  final Settings settings;
  final ApiKey key;

  const Choices({required this.settings, required this.key});

  Json toMap() => {
    'provider': settings.company.value,
    'model': settings.model.value,
    'limit': settings.limit.value,
    'questions': settings.questions.value,
    if (key.value.trim().isNotEmpty) 'key': key.value,
  };
}
