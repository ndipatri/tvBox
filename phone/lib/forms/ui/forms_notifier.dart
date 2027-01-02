import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../box/domain/surface_message.dart';
import '../domain/form_rules.dart';
import '../domain/forms_event.dart';
import '../domain/forms_hub.dart';
import '../domain/open_form.dart';
import '../domain/photos.dart';

sealed class FormState {}

final class NoFormNow implements FormState {
  const NoFormNow();
}

final class FormNow implements FormState {
  final OpenForm form;

  const FormNow(this.form);
}

final class FormsNotifier extends ChangeNotifier {
  final FormsHub _hub;
  final StreamController<PartId> _looks = StreamController<PartId>.broadcast(sync: true);
  late final StreamSubscription<FormsEvent> _listening;
  FormState _state = const NoFormNow();
  Shape _tv = Shape.unknown;

  FormsNotifier(this._hub) {
    _listening = _hub.events.listen(_changed);
  }

  FormState get state => _state;

  Shape get tv => _tv;

  Stream<PartId> get looks => _looks.stream;

  List<Month> get months => _hub.months;

  bool isOpen(SurfaceId id) => switch (_state) {
    FormNow(:final form) => form.id == id,
    NoFormNow() => false,
  };

  String noteAt(PartId part) => switch (_state) {
    FormNow(:final form) => form.noteAt(part),
    NoFormNow() => '',
  };

  bool isVideo(String name) => _hub.isVideo(name);

  void change(PartId part, Object? value) => _hub.change(part, value);

  Future<void> tap(PartId button) => _hub.tap(button);

  Future<void> notNow() => _hub.notNow();

  Future<void> pickPhoto(PartId part) => _hub.pickPhoto(part);

  Future<void> pickFiles(PartId part) => _hub.pickFiles(part);

  Future<void> pickOne(PartId part) => _hub.pickOne(part);

  void choose(PartId part, String value) => _hub.choose(part, value);

  void measure(SurfaceId id, PartId part, Measured measured) => _hub.measure(id, part, measured);

  Future<void> takeOut(PartId part, LineRef line) => _hub.takeOut(part, line);

  @override
  void dispose() {
    unawaited(_listening.cancel());
    unawaited(_looks.close());
    super.dispose();
  }

  void _changed(FormsEvent event) {
    switch (event) {
      case FormGone():
        _state = const NoFormNow();
      case FormChanged(:final form):
        _state = FormNow(form);
      case TvFaces(:final way):
        _tv = way;
      case LookAtPart(:final part):
        _looks.add(part);
        return;
    }
    notifyListeners();
  }
}
