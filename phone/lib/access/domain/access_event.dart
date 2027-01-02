import 'company.dart';

sealed class AccessEvent {}

final class Working implements AccessEvent {
  final bool now;

  const Working({required this.now});
}

sealed class Place implements AccessEvent {}

final class Opening implements Place {
  const Opening();
}

final class NeedsKey implements Place {
  final List<Company> companies;
  final CompanyId company;
  final String refused;

  const NeedsKey({required this.companies, required this.company, required this.refused});
}

final class Inside implements Place {
  const Inside();
}
