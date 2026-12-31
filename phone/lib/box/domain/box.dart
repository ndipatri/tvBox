import 'dart:typed_data';

import 'json.dart';

extension type const BoxPath(String value) {}

sealed class BoxAnswer {}

final class Given implements BoxAnswer {
  final Json value;

  const Given(this.value);
}

sealed class Trouble implements BoxAnswer {
  String get words;
}

final class Refused implements Trouble {
  final int status;
  @override
  final String words;

  const Refused({required this.status, required this.words});
}

final class OutOfReach implements Trouble {
  const OutOfReach();

  @override
  String get words => "Can't reach the box. Is this phone on the home Wi-Fi?";
}

sealed class PictureAnswer {}

final class PictureGiven implements PictureAnswer {
  final Uint8List bytes;

  const PictureGiven(this.bytes);
}

final class PictureBusy implements PictureAnswer {
  const PictureBusy();
}

final class PictureGone implements PictureAnswer {
  const PictureGone();
}

abstract interface class Box {
  Future<BoxAnswer> read(BoxPath path);
  Future<BoxAnswer> send(BoxPath path, Json body);
  Future<PictureAnswer> picture(BoxPath path);
}
