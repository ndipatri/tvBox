import 'dart:typed_data';

import '../../box/domain/box.dart';
import '../../box/domain/file_names.dart';

enum Shape { portrait, landscape, square, unknown }

enum Picking {
  onePhoto,
  oneVideo,
  onePhotoOrVideo,
  photosAndVideos;

  static Picking oneOf(String takes) => switch (takes) {
    'photos' => Picking.onePhoto,
    'videos' => Picking.oneVideo,
    _ => Picking.onePhotoOrVideo,
  };
}

Shape shapeOf(num width, num height) => switch ((width, height)) {
  (<= 0, _) || (_, <= 0) => Shape.unknown,
  _ when width == height => Shape.square,
  _ => width > height ? Shape.landscape : Shape.portrait,
};

abstract interface class PhoneFile {
  PhoneFileName get name;
  int get size;
  bool get isImage;
}

sealed class Redrawing {}

final class Redrawn implements Redrawing {
  final PhoneFile file;
  final Uint8List bytes;
  final Shape shape;

  const Redrawn({required this.file, required this.bytes, required this.shape});
}

final class Unreadable implements Redrawing {
  const Unreadable();
}

sealed class SendingEvent {}

final class SentSoFar implements SendingEvent {
  final int percent;

  const SentSoFar(this.percent);
}

final class Sent implements SendingEvent {
  final BoxFileName name;

  const Sent(this.name);
}

final class NotSent implements SendingEvent {
  final String words;

  const NotSent(this.words);
}

final class SendingLost implements SendingEvent {
  const SendingLost();
}

final class SendingStopped implements SendingEvent {
  const SendingStopped();
}

abstract interface class Sending {
  Stream<SendingEvent> get events;
  void stop();
}

abstract interface class Photos {
  Future<List<PhoneFile>> pick(Picking what);
  Future<Redrawing> redraw(PhoneFile file, {required int longest});
  Future<Shape> shapeOfVideo(PhoneFile file);
  Sending send(PhoneFile file, {required BoxPath to, required String type});
}
