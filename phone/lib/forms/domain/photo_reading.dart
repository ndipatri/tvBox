import '../../box/domain/surface_message.dart';

sealed class PhotoReading {
  String get says;
}

final class NotRead implements PhotoReading {
  const NotRead();

  @override
  String get says => '';
}

final class BeingRead implements PhotoReading {
  final bool isAfterLoss;

  const BeingRead({required this.isAfterLoss});

  @override
  String get says => 'The AI is reading the photo…';
}

final class AnswerLost implements PhotoReading {
  const AnswerLost();

  @override
  String get says => "The photo is there, but the box couldn't read it. Fill it in yourself, or pick it again.";
}

final class NotReadable implements PhotoReading {
  @override
  final String says;

  const NotReadable(this.says);
}

final class PhotoRead implements PhotoReading {
  final Set<PartId> missing;
  @override
  final String says;

  const PhotoRead({required this.missing, required this.says});
}

final class FoundOnPhoto {
  final Map<PartId, String> values;
  final List<PartId> missing;

  const FoundOnPhoto({required this.values, required this.missing});

  PhotoRead readFor({required Set<PartId> typed, required String Function(PartId part) labelOf}) {
    List<String> labels(Iterable<PartId> parts) => [...parts.where((part) => !typed.contains(part)).map(labelOf)];
    return PhotoRead(missing: Set.unmodifiable(missing), says: _wordsFor(labels(values.keys), labels(missing)));
  }

  String _wordsFor(List<String> filled, List<String> notFound) {
    if (values.isEmpty) return "The box couldn't read anything about it on that photo. Fill it in yourself.";
    final start = filled.isEmpty ? 'What you typed was kept.' : 'Filled in from the photo: ${_all(filled)}.';
    if (notFound.isNotEmpty) return '$start Not found: ${_all(notFound)}, so check ${notFound.length == 1 ? 'that' : 'those'}.';
    return filled.isEmpty ? start : '$start Check ${filled.length == 1 ? 'it' : 'them'} before you save.';
  }

  String _all(List<String> labels) => labels.length == 1 ? labels.single : '${labels.take(labels.length - 1).join(', ')} and ${labels.last}';
}
