import 'dart:async';

import '../../box/domain/box.dart';
import '../../box/domain/json.dart';
import '../../box/domain/kept.dart';
import '../../box/domain/phone_page.dart';
import '../../notices/domain/notices_hub.dart';
import 'access_event.dart';
import 'company.dart';

final class AccessHub {
  static const _chat = BoxPath('/api/chat');
  static const _setup = BoxPath('/api/chat/setup');
  static const _off = BoxPath('/api/chat/off');

  final Box _box;
  final Kept _kept;
  final PhonePage _page;
  final NoticesHub _notices;
  final StreamController<AccessEvent> _events = StreamController<AccessEvent>.broadcast(sync: true);
  List<Company> _companies = const [];
  Place _place = const Opening();
  bool _working = false;

  AccessHub({required this._box, required this._kept, required this._page, required this._notices});

  Stream<AccessEvent> get events => _events.stream;

  Future<void> start() {
    _page.returns.listen(_cameBack);
    return begin();
  }

  Future<void> begin() async {
    switch (await _box.read(_chat)) {
      case Trouble(:final words):
        _notices.wrong(words);
      case Given(:final value):
        _notices.quiet();
        _takeNewVersion(value);
        _companies = List.unmodifiable(value.maps('providers').map(Company.fromMap));
        _go(switch (value) {
          {'ready': true} => const Inside(),
          _ => FirstSetUp(_companies),
        });
    }
  }

  Future<void> setUp(Choices choices) => _once(() async {
    _notices.say('Checking…');
    await _enter(await _box.send(_setup, choices.toMap()));
  });

  Future<void> takeOff() => _once(() async => _enter(await _box.send(_off, const {})));

  void openSettings(Settings settings) {
    _notices.quiet();
    _go(ChangingSettings(companies: _companies, settings: settings));
  }

  Future<void> leaveSettings() => _once(begin);

  void open(Uri address) => _page.open(address);

  Future<void> lookAtVersion() async {
    if (await _box.read(_chat) case Given(:final value)) _takeNewVersion(value);
  }

  Future<void> _cameBack(void _) async {
    switch (_place) {
      case Opening():
        await begin();
      case Inside() || FirstSetUp() || ChangingSettings():
        if (await _box.read(_chat) case Given(:final value)) {
          _takeNewVersion(value);
          _follow(value);
        }
    }
  }

  void _follow(Json value) {
    if (_working) return;
    switch ((_place, value)) {
      case (FirstSetUp(), {'ready': true}):
        _go(const Inside());
      case (ChangingSettings(), {'ready': false}):
        _go(FirstSetUp(_companies));
      case _:
        return;
    }
  }

  Future<void> _enter(BoxAnswer answer) async {
    switch (answer) {
      case Refused(:final status, :final words) when status == 403 || (status == 409 && _place is FirstSetUp):
        await begin();
        _notices.wrong(words);
      case Trouble(:final words):
        _notices.wrong(words);
      case Given(:final value):
        await begin();
        if (value.text('message') case final message when message.isNotEmpty) _notices.say(message);
    }
  }

  void _takeNewVersion(Json value) {
    final has = value.text('app');
    final tried = switch (_kept.read(KeptName.version)) {
      Held(:final text) => text,
      NothingHeld() => '',
    };
    if (has.isEmpty || has == _page.version.value || has == tried) return;
    _kept.keep(KeptName.version, has);
    _page.loadAgain();
  }

  Future<void> _once(Future<void> Function() work) async {
    if (_working) return;
    _work(now: true);
    _notices.quiet();
    try {
      await work();
    } finally {
      _work(now: false);
    }
  }

  void _work({required bool now}) {
    _working = now;
    _events.add(Working(now: now));
  }

  void _go(Place place) {
    _place = place;
    _events.add(place);
  }
}
