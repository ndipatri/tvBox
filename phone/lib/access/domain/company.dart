import '../../box/domain/json.dart';

extension type const CompanyId(String value) {}

extension type const ApiKey(String value) {}

extension type const Pin(String value) {}

final class Company {
  final CompanyId id;
  final String name;
  final Uri keysPage;
  final Uri dataPage;
  final String limitHint;

  const Company({required this.id, required this.name, required this.keysPage, required this.dataPage, required this.limitHint});

  factory Company.fromMap(Json map) => Company(
    id: CompanyId(map.text('id')),
    name: map.text('name'),
    keysPage: Uri.parse(map.text('keysPage')),
    dataPage: Uri.parse(map.text('dataPage')),
    limitHint: map.text('limitHint'),
  );
}

final class NewKey {
  final CompanyId _company;
  final ApiKey _key;
  final Pin _pin;

  const NewKey({required this._company, required this._key, required this._pin});

  Json toMap() => {'provider': _company.value, 'key': _key.value, 'pin': _pin.value};
}
