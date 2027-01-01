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
  static const _measureAgain = [100, 300, 700];
  static const _afterLettingGo = Duration(milliseconds: 60);

  static final _asks = RegExp(r'^#edit=([a-z0-9][a-z0-9-]{0,39})$');

  @override
  final PageName askedFirst = _takeAsked();

  final Clock _clock;
  final StreamController<void> _returns = StreamController<void>.broadcast(sync: true);
  final StreamController<PageName> _asked = StreamController<PageName>.broadcast(sync: true);

  BrowserPage(this._clock) {
    web.window.addEventListener('popstate', _wentTo.toJS);
    web.window.addEventListener('hashchange', _wentTo.toJS);
    web.document.addEventListener('visibilitychange', _seen.toJS);
    web.document.addEventListener('focusin', _entered.toJS);
    web.window.visualViewport?.addEventListener('resize', _resized.toJS);
  }

  @override
  AppVersion get version => AppVersion(_madeWith ?? '');

  @override
  Stream<void> get returns => _returns.stream;

  @override
  Stream<PageName> get asked => _asked.stream;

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

  web.Element? get _focused => switch (web.document.activeElement) {
    web.Element(shadowRoot: web.ShadowRoot(activeElement: final web.Element inside)) => inside,
    final at => at,
  };

  static PageName _takeAsked() {
    final page = PageName(_asks.firstMatch(web.window.location.hash)?.group(1) ?? '');
    if (page.value.isNotEmpty) web.window.history.replaceState(web.window.history.state, '', web.window.location.pathname);
    return page;
  }

  void _wentTo(web.Event event) {
    final page = _takeAsked();
    if (page.value.isEmpty) return;
    event.stopImmediatePropagation();
    _asked.add(page);
  }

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

  void _resized(web.Event event) {
    if (!event.isTrusted) return;
    for (final wait in _measureAgain) {
      _clock.after(Duration(milliseconds: wait), _fill);
    }
  }

  void _fill() {
    if ((web.window.visualViewport, web.document.querySelector('flutter-view')) case (final web.VisualViewport seen, final web.Element app)
        when seen.height > app.clientHeight + 1) {
      if (_focused case final web.Element field when field.isA<web.HTMLElement>()) (field as web.HTMLElement).blur();
      _clock.after(_afterLettingGo, () => seen.dispatchEvent(web.Event('resize')));
    }
  }

  void _tell(web.Element field) {
    if (field.matches(':focus')) field.dispatchEvent(web.FocusEvent('focus'));
  }
}
