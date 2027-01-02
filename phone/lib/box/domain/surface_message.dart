import 'json.dart';

extension type const SurfaceId(String value) {}

extension type const PartId(String value) {}

extension type const Part(Json value) {
  PartId get id => PartId(value.text('id'));
  String get kind => value.text('component');
  String get label => value.text('label');
  PartId get child => PartId(value.text('child'));
  PartId get mover => PartId(value.text('mover'));
  bool get picksOne => kind == 'PicturePicker';
  bool get isSecret => kind == 'SecretField';
  bool get hasPicture => kind == 'Image' || value.text('now').isNotEmpty;
  String get eventName => value.inside('action').inside('event').text('name');
}

extension type const SurfaceMessage(Json value) {
  Json get _made => value.inside('createSurface');
  SurfaceId get id => SurfaceId(_made.text('surfaceId'));
  String get catalog => _made.text('catalogId');
  String get version => value.text('version');
  Json get data => _made.inside('dataModel');
  List<Part> get parts => [for (final part in _made.maps('components')) Part(part)];
  List<Part> get withPictures => [...parts.where((part) => part.hasPicture)];
  List<Part> kind(String kind) => [...parts.where((part) => part.kind == kind)];
}
