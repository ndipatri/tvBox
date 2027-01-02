import 'package:web/web.dart' as web;

import '../domain/kept.dart';

final class BrowserKept implements Kept {
  final Map<KeptName, String> _visit = {};

  @override
  KeptText read(KeptName name) => switch (_visit[name] ?? _stored(name)) {
    final String text => Held(text),
    null => const NothingHeld(),
  };

  @override
  void keep(KeptName name, String text) {
    try {
      _storage(name).setItem(_key(name), text);
      _visit.remove(name);
    } on Object {
      _visit[name] = text;
    }
  }

  @override
  void forget(KeptName name) {
    _visit.remove(name);
    try {
      _storage(name).removeItem(_key(name));
    } on Object {
      return;
    }
  }

  String? _stored(KeptName name) {
    try {
      return _storage(name).getItem(_key(name));
    } on Object {
      return null;
    }
  }

  web.Storage _storage(KeptName name) => switch (name) {
    KeptName.pass => web.window.localStorage,
    KeptName.form || KeptName.words || KeptName.suggested || KeptName.version || KeptName.edit => web.window.sessionStorage,
  };

  String _key(KeptName name) => switch (name) {
    KeptName.pass => 'tvbox-chat-pass',
    KeptName.form => 'tvbox-chat-form',
    KeptName.words => 'tvbox-chat-words',
    KeptName.suggested => 'tvbox-chat-suggested',
    KeptName.version => 'tvbox-chat-version',
    KeptName.edit => 'tvbox-chat-edit',
  };
}
