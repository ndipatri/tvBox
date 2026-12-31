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

final class FirstSetUp implements Place {
  final List<Company> companies;

  const FirstSetUp(this.companies);
}

final class ChangingSettings implements Place {
  final List<Company> companies;
  final Settings settings;

  const ChangingSettings({required this.companies, required this.settings});
}

final class AskingPin implements Place {
  const AskingPin();
}

final class Inside implements Place {
  const Inside();
}
