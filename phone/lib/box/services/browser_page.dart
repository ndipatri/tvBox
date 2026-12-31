import 'dart:async';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import '../domain/clock.dart';
import '../domain/phone_page.dart';

@JS('tvboxApp')
external String? get _madeWith;

final class BrowserPage implements PhonePage {
  static const _field = '[data-semantics-role=text-field]';
  static const _tellAgain = [100, 200, 400, 800, 1200];

  final Clock _clock;
  final StreamController<void> _returns = StreamController<void>.broadcast(sync: true);

  BrowserPage(this._clock) {
    web.document.addEventListener('visibilitychange', _seen.toJS);
    web.document.addEventListener('focusin', _entered.toJS);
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

  void _entered(web.Event event) {
    if (event.composedPath().toDart.firstOrNull case final web.Element field when field.matches(_field)) {
      for (final wait in _tellAgain) {
        _clock.after(Duration(milliseconds: wait), () => _tell(field));
      }
    }
  }

  void _tell(web.Element field) {
    if (field.matches(':focus')) field.dispatchEvent(web.FocusEvent('focus'));
  }
}
