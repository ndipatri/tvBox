import 'dart:convert';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import '../domain/box.dart';
import '../domain/json.dart';
import '../domain/kept.dart';

final class BrowserBox implements Box {
  static const Duration _longestPicture = Duration(seconds: 20);

  final Kept _kept;

  const BrowserBox(this._kept);

  @override
  Future<BoxAnswer> read(BoxPath path) => _ask(path, web.RequestInit(headers: _headers()));

  @override
  Future<BoxAnswer> send(BoxPath path, Json body) =>
      _ask(path, web.RequestInit(method: 'POST', headers: _headers()..set('Content-Type', 'application/json'), body: jsonEncode(body).toJS));

  @override
  Future<PictureAnswer> picture(BoxPath path) async {
    final ofChat = path.value.startsWith('/api/chat');
    final init = ofChat ? web.RequestInit(headers: _headers()) : web.RequestInit(signal: web.AbortSignal.timeout(_longestPicture.inMilliseconds));
    try {
      final response = await web.window.fetch(path.value.toJS, init).toDart;
      return switch (response) {
        web.Response(ok: true) => PictureGiven((await response.arrayBuffer().toDart).toDart.asUint8List()),
        web.Response(status: 503) => const PictureBusy(),
        _ => const PictureGone(),
      };
    } on Object {
      return const PictureGone();
    }
  }

  web.Headers _headers() {
    final headers = web.Headers();
    if (_kept.read(KeptName.pass) case Held(:final text)) headers.set('X-Chat-Pass', text);
    return headers;
  }

  Future<BoxAnswer> _ask(BoxPath path, web.RequestInit init) async {
    try {
      final response = await web.window.fetch(path.value.toJS, init).toDart;
      final value = switch (jsonDecode((await response.text().toDart).toDart)) {
        final Map<String, Object?> map => map,
        _ => const <String, Object?>{},
      };
      return response.ok ? Given(value) : Refused(status: response.status, words: value.text('error'));
    } on Object {
      return const OutOfReach();
    }
  }
}
