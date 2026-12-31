import 'dart:async';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import '../domain/phone_page.dart';

@JS('tvboxApp')
external String? get _madeWith;

final class BrowserPage implements PhonePage {
  final StreamController<void> _returns = StreamController<void>.broadcast(sync: true);

  BrowserPage() {
    web.document.addEventListener('visibilitychange', _seen.toJS);
  }

  @override
  AppVersion get version => AppVersion(_madeWith ?? '');

  @override
  Stream<void> get returns => _returns.stream;

  @override
  Copying copy(String words) {
    final had = web.document.activeElement;
    final area = web.HTMLTextAreaElement()
      ..value = words
      ..readOnly = true;
    area.style
      ..position = 'fixed'
      ..top = '0'
      ..opacity = '0';
    web.document.body?.append(area);
    area
      ..select()
      ..setSelectionRange(0, words.length);
    final copied = web.document.execCommand('copy');
    area.remove();
    if (had case final web.Element element when element.isA<web.HTMLElement>()) (element as web.HTMLElement).focus();
    return copied ? Copying.copied : Copying.refused;
  }

  @override
  void loadAgain() => web.window.location.reload();

  @override
  void open(Uri address) => web.window.open(address.toString(), '_blank', 'noopener,noreferrer');

  void _seen(web.Event event) {
    if (!web.document.hidden) _returns.add(null);
  }
}
