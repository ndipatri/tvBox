import '../../box/domain/json.dart';
import '../../box/domain/surface_message.dart';

enum MediaKind { photo, video, other }

final class Month {
  final String name;
  final int days;

  const Month({required this.name, required this.days});
}

abstract interface class FormRules {
  List<Month> get months;
  int get mostFiles;
  Object? startOf(Part part, Json data);
  bool hasValue(Part part);
  Object? valueOf(Part part, Object? held);
  String wrongWith(Part part, Object? value);
  List<PartId> sendsOf(SurfaceMessage form, PartId button);
  Json tapped(SurfaceMessage form, PartId button, Map<PartId, Object?> values, DateTime when);
  MediaKind kindOf(String name);
  String fileWrong(String name, int bytes);
}
