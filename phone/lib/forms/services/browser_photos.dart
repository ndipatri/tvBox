import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';
import 'dart:math';

import 'package:web/web.dart' as web;

import '../../box/domain/box.dart';
import '../../box/domain/json.dart';
import '../../box/domain/kept.dart';
import '../../box/domain/file_names.dart';
import '../domain/photos.dart';

final class _BrowserFile implements PhoneFile {
  @override
  final PhoneFileName name;
  final web.Blob blob;

  const _BrowserFile({required this.name, required this.blob});

  @override
  int get size => blob.size;

  @override
  bool get isImage => blob.type.startsWith('image/');
}

final class BrowserPhotos implements Photos {
  static const _longestLook = Duration(seconds: 5);

  final Kept _kept;

  const BrowserPhotos(this._kept);

  @override
  Future<List<PhoneFile>> pick(Picking what) {
    final picked = Completer<List<PhoneFile>>();
    final input = web.HTMLInputElement()
      ..type = 'file'
      ..accept = switch (what) {
        Picking.onePhoto => 'image/*',
        Picking.oneVideo => 'video/*',
        Picking.onePhotoOrVideo || Picking.photosAndVideos => 'image/*,video/*',
      }
      ..multiple = what == Picking.photosAndVideos;
    input.style.display = 'none';
    web.document.body?.append(input);
    void end(web.Event event) {
      if (picked.isCompleted) return;
      picked.complete(_filesOf(input));
      input.remove();
    }

    input
      ..addEventListener('change', end.toJS)
      ..addEventListener('cancel', end.toJS)
      ..click();
    return picked.future;
  }

  @override
  Future<Redrawing> redraw(PhoneFile file, {required int longest}) async {
    try {
      final image = await web.window.createImageBitmap(_blobOf(file), web.ImageBitmapOptions(imageOrientation: 'from-image')).toDart;
      final scale = min(1, longest / max(image.width, image.height));
      final canvas = web.HTMLCanvasElement()
        ..width = max(1, (image.width * scale).round())
        ..height = max(1, (image.height * scale).round());
      if (canvas.getContext('2d') case final web.CanvasRenderingContext2D pen) {
        pen
          ..fillStyle = '#fff'.toJS
          ..fillRect(0, 0, canvas.width, canvas.height)
          ..drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      final blob = await _jpegOf(canvas);
      final bytes = (await blob.arrayBuffer().toDart).toDart.asUint8List();
      return Redrawn(
        file: _BrowserFile(name: file.name, blob: blob),
        bytes: bytes,
        shape: shapeOf(canvas.width, canvas.height),
      );
    } on Object {
      return const Unreadable();
    }
  }

  @override
  Future<Shape> shapeOfVideo(PhoneFile file) async {
    final seen = Completer<Shape>();
    final address = web.URL.createObjectURL(_blobOf(file));
    final video = web.HTMLVideoElement()..preload = 'metadata';
    void known(web.Event event) => seen.complete(shapeOf(video.videoWidth, video.videoHeight));
    void unknown(web.Event event) => seen.complete(Shape.unknown);
    video
      ..addEventListener('loadedmetadata', known.toJS, web.AddEventListenerOptions(once: true))
      ..addEventListener('error', unknown.toJS, web.AddEventListenerOptions(once: true))
      ..src = address;
    final shape = await seen.future.timeout(_longestLook, onTimeout: () => Shape.unknown);
    web.URL.revokeObjectURL(address);
    return shape;
  }

  @override
  Sending send(PhoneFile file, {required BoxPath to, required String type}) => _BrowserSending(
    blob: _blobOf(file),
    to: to,
    type: type,
    pass: switch (_kept.read(KeptName.pass)) {
      Held(:final text) => text,
      NothingHeld() => '',
    },
  );

  List<PhoneFile> _filesOf(web.HTMLInputElement input) => switch (input.files) {
    final web.FileList files => [
      for (var i = 0; i < files.length; i++)
        if (files.item(i) case final web.File file) _BrowserFile(name: PhoneFileName(file.name), blob: file),
    ],
    null => const [],
  };

  web.Blob _blobOf(PhoneFile file) => switch (file) {
    _BrowserFile(:final blob) => blob,
    _ => throw ArgumentError.value(file, 'file', 'was not picked here'),
  };

  Future<web.Blob> _jpegOf(web.HTMLCanvasElement canvas) {
    final made = Completer<web.Blob>();
    void take(web.Blob? blob) => switch (blob) {
      final web.Blob blob => made.complete(blob),
      null => made.completeError(StateError('No picture was made.')),
    };
    canvas.toBlob(take.toJS, 'image/jpeg', 0.85.toJS);
    return made.future;
  }
}

final class _BrowserSending implements Sending {
  final web.XMLHttpRequest _request = web.XMLHttpRequest();
  final StreamController<SendingEvent> _events = StreamController<SendingEvent>();

  _BrowserSending({required web.Blob blob, required BoxPath to, required String type, required String pass}) {
    _request.upload.addEventListener('progress', _progress.toJS);
    _request
      ..addEventListener('load', _answered.toJS)
      ..addEventListener('error', _lost.toJS)
      ..addEventListener('abort', _stopped.toJS)
      ..open('POST', to.value)
      ..setRequestHeader('X-Chat-Pass', pass)
      ..setRequestHeader('Content-Type', type)
      ..send(blob);
  }

  @override
  Stream<SendingEvent> get events => _events.stream;

  @override
  void stop() => _request.abort();

  void _progress(web.ProgressEvent event) {
    if (event.lengthComputable && event.total > 0 && !_events.isClosed) _events.add(SentSoFar((event.loaded * 100) ~/ event.total));
  }

  void _answered(web.Event event) => _end(_request.status == 200 ? Sent(BoxFileName(_said('name', ''))) : NotSent(_said('error', 'The box refused it.')));

  void _lost(web.Event event) => _end(const SendingLost());

  void _stopped(web.Event event) => _end(const SendingStopped());

  void _end(SendingEvent last) {
    if (_events.isClosed) return;
    _events.add(last);
    unawaited(_events.close());
  }

  String _said(String name, String instead) {
    try {
      if (jsonDecode(_request.responseText) case final Map<String, Object?> value when value.text(name).isNotEmpty) return value.text(name);
    } on FormatException {
      return instead;
    }
    return instead;
  }
}
