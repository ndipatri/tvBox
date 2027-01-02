import 'dart:typed_data';

import '../../box/domain/json.dart';
import '../../box/domain/surface_message.dart';
import '../../box/domain/file_names.dart';
import '../../pictures/domain/picture_shape.dart';
import 'photos.dart';

extension type const LineRef(String value) {}

sealed class Thumb {}

final class NoThumb implements Thumb {
  const NoThumb();
}

final class PhotoThumb implements Thumb {
  final Uint8List bytes;

  const PhotoThumb(this.bytes);
}

sealed class LineStage {}

final class GettingReady implements LineStage {
  const GettingReady();
}

final class WaitingToBeSent implements LineStage {
  const WaitingToBeSent();
}

final class BeingSent implements LineStage {
  final int percent;

  const BeingSent(this.percent);
}

final class OnTheBox implements LineStage {
  final BoxFileName name;

  const OnTheBox(this.name);
}

final class FileLine {
  final LineRef ref;
  final PhoneFileName called;
  final Shape shape;
  final Thumb thumb;
  final LineStage stage;

  const FileLine({required this.ref, required this.called, required this.shape, required this.thumb, required this.stage});

  String get says => switch (stage) {
    GettingReady() || OnTheBox() => called,
    WaitingToBeSent() => '$called: waiting to be sent',
    BeingSent(:final percent) => '$called: $percent%. Keep this page open.',
  };

  bool get isOnTheBox => switch (stage) {
    OnTheBox() => true,
    GettingReady() || WaitingToBeSent() || BeingSent() => false,
  };

  FileLine at(LineStage next) => FileLine(ref: ref, called: called, shape: shape, thumb: thumb, stage: next);

  FileLine shaped(Shape next) => FileLine(ref: ref, called: called, shape: next, thumb: thumb, stage: stage);

  FileLine showing(Thumb next) => FileLine(ref: ref, called: called, shape: shape, thumb: next, stage: stage);

  String noteFor(Shape tv) => switch ((shape, tv)) {
    (Shape.unknown || Shape.square, _) || (_, Shape.unknown || Shape.square) => '',
    _ when shape == tv => '',
    _ => "It is ${shape.name}, and the TV faces ${tv.name}, so it won't show.",
  };

  Json toMap() => {'called': called, 'shape': shape == Shape.unknown ? null : shape.name};
}

sealed class PhotoStage {
  String get says;
}

final class NoPhoto implements PhotoStage {
  const NoPhoto();

  @override
  String get says => '';
}

final class SendingPhoto implements PhotoStage {
  const SendingPhoto();

  @override
  String get says => 'Sending the photo…';
}

final class EarlierPhoto implements PhotoStage {
  const EarlierPhoto();

  @override
  String get says => 'The photo you picked before is still there.';
}

final class PhotoOnBox implements PhotoStage {
  const PhotoOnBox();

  @override
  String get says => 'The photo you picked is on the box.';
}

final class PhotoShown implements PhotoStage {
  final Uint8List bytes;

  const PhotoShown(this.bytes);

  @override
  String get says => '';
}

final class Measured {
  final String chosen;
  final PictureShape shape;

  const Measured({required this.chosen, required this.shape});
}

final class OpenForm {
  final SurfaceMessage message;
  final Map<PartId, Object?> values;
  final Map<PartId, String> wrong;
  final Map<PartId, List<FileLine>> lines;
  final Map<PartId, PhotoStage> photos;
  final Map<PartId, Measured> measured;
  final Set<PartId> picking;
  final int sendingFiles;
  final bool going;
  final bool closing;
  final String said;

  const OpenForm({
    required this.message,
    required this.values,
    required this.wrong,
    required this.lines,
    required this.photos,
    required this.measured,
    required this.picking,
    required this.sendingFiles,
    required this.going,
    required this.closing,
    required this.said,
  });

  SurfaceId get id => message.id;

  bool get hasSecrets => _secrets.isNotEmpty;

  bool get isBusy => going || picking.isNotEmpty;

  bool get canBeSent => !isBusy;

  bool get canBeClosed => !closing && !going && picking.length == sendingFiles;

  List<FileLine> linesOf(PartId part) => lines[part] ?? const [];

  String chosenAt(PartId part) => switch (values[part]) {
    final String value => value,
    _ => '',
  };

  Thumb thumbAt(PartId part) => linesOf(part).where((line) => line.isOnTheBox).map((line) => line.thumb).lastOrNull ?? const NoThumb();

  PhotoStage photoOf(PartId part) => photos[part] ?? const NoPhoto();

  bool hasNothingToMove(PartId mover) => message.parts.any((part) => part.mover == mover && _fits(part));

  OpenForm holding(PartId part, Object? value) => _with(values: {...values, part: value}, wrong: _without(part));

  OpenForm forgettingSecrets() => _with(values: {...values, for (final part in _secrets) part: ''});

  OpenForm finding(Map<PartId, String> next) => _with(wrong: next);

  OpenForm findingAt(PartId part, String words) => _with(wrong: words.isEmpty ? _without(part) : {...wrong, part: words});

  OpenForm listing(PartId part, List<FileLine> next) => _with(lines: {...lines, part: List.unmodifiable(next)});

  OpenForm showing(PartId part, PhotoStage next) => _with(photos: {...photos, part: next});

  OpenForm measuring(PartId part, Measured next) => _with(measured: {...measured, part: next});

  OpenForm sayingBelow(String words) => _with(said: words);

  OpenForm sending({required bool now}) => _with(going: now);

  OpenForm beingClosed({required bool now}) => _with(closing: now);

  OpenForm startsPicking(PartId part, {required bool files}) => _with(picking: {...picking, part}, sendingFiles: sendingFiles + (files ? 1 : 0));

  OpenForm endsPicking(PartId part, {required bool files}) =>
      _with(picking: {...picking.where((one) => one != part)}, sendingFiles: sendingFiles - (files ? 1 : 0));

  Json toMap() => {
    'id': id.value,
    'values': {
      for (final MapEntry(:key, :value) in values.entries)
        if (!_secrets.contains(key)) key.value: value,
    },
    'files': {
      for (final line in lines.values.expand((all) => all))
        if (line.stage case OnTheBox(:final name)) name.value: line.toMap(),
    },
  };

  Set<PartId> get _secrets => {
    for (final part in message.parts)
      if (part.isSecret) part.id,
  };

  bool _fits(Part part) => switch (measured[part.id]) {
    Measured(:final chosen, :final shape) when chosen == chosenAt(part.id) => shape.fits(part.value.number('shape').toDouble()),
    _ => false,
  };

  Map<PartId, String> _without(PartId part) => {
    for (final MapEntry(:key, :value) in wrong.entries)
      if (key != part) key: value,
  };

  OpenForm _with({
    Map<PartId, Object?>? values,
    Map<PartId, String>? wrong,
    Map<PartId, List<FileLine>>? lines,
    Map<PartId, PhotoStage>? photos,
    Map<PartId, Measured>? measured,
    Set<PartId>? picking,
    int? sendingFiles,
    bool? going,
    bool? closing,
    String? said,
  }) => OpenForm(
    message: message,
    values: Map.unmodifiable(values ?? this.values),
    wrong: Map.unmodifiable(wrong ?? this.wrong),
    lines: Map.unmodifiable(lines ?? this.lines),
    photos: Map.unmodifiable(photos ?? this.photos),
    measured: Map.unmodifiable(measured ?? this.measured),
    picking: Set.unmodifiable(picking ?? this.picking),
    sendingFiles: sendingFiles ?? this.sendingFiles,
    going: going ?? this.going,
    closing: closing ?? this.closing,
    said: said ?? this.said,
  );
}
