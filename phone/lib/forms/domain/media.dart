import '../../box/domain/json.dart';

final class Media {
  static const _uploads = 'photos/';

  final String value;
  final String label;

  const Media({required this.value, required this.label});

  factory Media.fromMap(Json map) => Media(value: map.text('value'), label: map.text('label'));

  bool get isUpload => value.startsWith(_uploads);
}

final class MediaSection {
  final String title;
  final List<Media> media;

  const MediaSection({required this.title, required this.media});

  static List<MediaSection> of(List<Media> all) => List.unmodifiable(
    [
      MediaSection(title: 'Added on this box', media: [...all.where((one) => one.isUpload)]),
      MediaSection(title: 'From GitHub', media: [...all.where((one) => !one.isUpload)]),
    ].where((section) => section.media.isNotEmpty),
  );
}
