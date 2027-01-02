import '../../box/domain/json.dart';

extension type const CompanyId(String value) {}

extension type const ModelId(String value) {}

extension type const ApiKey(String value) {
  Json toMap() => {if (value.trim().isNotEmpty) 'key': value};
}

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

  Json toMap() => {'provider': company.value, 'model': model.value, 'limit': limit.value, 'questions': questions.value};

  Json changesFrom(Settings was) => {
    if (company != was.company) 'provider': company.value,
    if (company != was.company || model != was.model) 'model': model.value,
    if (limit != was.limit) 'limit': limit.value,
    if (questions != was.questions) 'questions': questions.value,
  };
}

sealed class Choices {
  Json toMap();
}

final class FirstChoices implements Choices {
  final Settings _settings;
  final ApiKey _key;

  const FirstChoices({required this._settings, required this._key});

  @override
  Json toMap() => {'first': true, ..._settings.toMap(), ..._key.toMap()};
}

final class ChangedChoices implements Choices {
  final Settings _settings;
  final Settings _was;
  final ApiKey _key;

  const ChangedChoices({required this._settings, required this._was, required this._key});

  @override
  Json toMap() => {..._settings.changesFrom(_was), ..._key.toMap()};
}
