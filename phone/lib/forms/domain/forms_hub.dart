import 'dart:async';
import 'dart:convert';
import 'dart:math';

import '../../box/domain/box.dart';
import '../../box/domain/clock.dart';
import '../../box/domain/file_names.dart';
import '../../box/domain/json.dart';
import '../../box/domain/kept.dart';
import '../../box/domain/surface_message.dart';
import '../../conversation/domain/conversation_event.dart';
import '../../conversation/domain/conversation_hub.dart';
import '../../conversation/domain/talk.dart';
import '../../notices/domain/notices_hub.dart';
import 'form_rules.dart';
import 'forms_event.dart';
import 'open_form.dart';
import 'photo_reading.dart';
import 'photos.dart';

sealed class _Now {}

final class _None implements _Now {
  const _None();
}

final class _Open implements _Now {
  final OpenForm form;

  const _Open(this.form);
}

final class FormsHub {
  static const _longestForPage = 1600;
  static const _longestForTv = 1920;

  final Box _box;
  final Kept _kept;
  final Clock _clock;
  final Photos _photos;
  final FormRules _rules;
  final NoticesHub _notices;
  final ConversationHub _conversation;
  final Random _random = Random();
  final StreamController<FormsEvent> _events = StreamController<FormsEvent>.broadcast(sync: true);
  final Map<LineRef, Sending> _sendings = {};
  _Now _now = const _None();

  FormsHub({
    required this._box,
    required this._kept,
    required this._clock,
    required this._photos,
    required this._rules,
    required this._notices,
    required this._conversation,
  });

  Stream<FormsEvent> get events => _events.stream;

  List<Month> get months => _rules.months;

  void start() => _conversation.events.listen(_heard);

  bool isVideo(String name) => _rules.kindOf(name) == MediaKind.video;

  void change(PartId part, Object? value) {
    if (_now case _Open(:final form) when form.values[part] != value) _set(form.id, (form) => form.typing(part, value));
  }

  Future<void> tap(PartId button) async {
    if (_now case _Open(:final form) when form.canBeSent) {
      final sent = {for (final part in _rules.sendsOf(form.message, button)) part: _valueNow(form, part)};
      final wrong = {
        for (final MapEntry(:key, :value) in sent.entries)
          if (_rules.wrongWith(_partOf(form, key), value) case final words when words.isNotEmpty) key: words,
      };
      _set(form.id, (form) => form.sayingBelow('').finding(wrong));
      if (wrong.isNotEmpty) return _events.add(LookAtPart(wrong.keys.first));
      await _send(form, button, sent);
    }
  }

  Future<void> notNow() async {
    if (_now case _Open(:final form) when form.canBeClosed) {
      _notices.quiet();
      _set(form.id, (form) => form.beingClosed(now: true));
      final answer = await _box.send(const BoxPath('/api/chat/form/close'), {'id': form.id.value});
      if (answer case Trouble(:final words)) _notices.wrong(words);
      await _conversation.read();
      _set(form.id, (form) => form.beingClosed(now: false));
    }
  }

  Future<void> pickPhoto(PartId part) async {
    if (_now case _Open(form: OpenForm(:final id))) {
      final files = await _photos.pick(Picking.onePhoto);
      if (files.isEmpty || !_canPick(id, part)) return;
      final had = _hasPhoto(id, part);
      _set(id, (form) => form.startsPicking(part, files: false).findingAt(part, '').showing(part, const SendingPhoto()));
      final (name, stage, words) = await _sendPhoto(id, part, files.first);
      _set(id, (form) {
        final held = name.value.isEmpty ? form : form.holding(part, name.value);
        final next = words.isEmpty ? stage : (had ? const EarlierPhoto() : const NoPhoto());
        return held.showing(part, next).findingAt(part, words).endsPicking(part, files: false);
      });
    }
  }

  Future<void> pickFiles(PartId part) async {
    if (_now case _Open(form: OpenForm(:final id))) {
      final files = await _photos.pick(Picking.photosAndVideos);
      if (files.isEmpty || !_canPick(id, part)) return;
      final lines = [for (final file in files) (file: file, line: _lineOf(file))];
      _set(id, (form) => form.startsPicking(part, files: true).findingAt(part, '').listing(part, [...form.linesOf(part), ...lines.map((one) => one.line)]));
      final refused = <String>[];
      for (final (:file, :line) in lines) {
        if (!_isListed(id, part, line.ref)) continue;
        final words = await _sendOne(id, part, file, line);
        if (words.isEmpty || !_isListed(id, part, line.ref)) continue;
        _unlist(id, part, line.ref);
        refused.add('${line.called}: $words');
      }
      _set(id, (form) => form.endsPicking(part, files: true).findingAt(part, refused.join(' ')));
    }
  }

  Future<void> pickOne(PartId part) async {
    if (_now case _Open(form: OpenForm(:final id) && final form)) {
      final files = await _photos.pick(Picking.oneOf(_partOf(form, part).value.text('takes')));
      if (files.isEmpty || !_canPick(id, part)) return;
      final line = _lineOf(files.first);
      _set(id, (form) => form.startsPicking(part, files: true).reading(part, const NotRead()).findingAt(part, '').listing(part, [...form.linesOf(part), line]));
      final words = await _sendOne(id, part, files.first, line);
      final isRefused = words.isNotEmpty && _isListed(id, part, line.ref);
      if (isRefused) _unlist(id, part, line.ref);
      _set(id, (form) => form.endsPicking(part, files: true).findingAt(part, isRefused ? '${line.called}: $words' : ''));
      _readPhotos();
    }
  }

  void choose(PartId part, String value) {
    if (_now case _Open(:final form) when !form.going) {
      final fromPhone = form.linesOf(part);
      for (final line in fromPhone) {
        unawaited(takeOut(part, line.ref));
      }
      _set(form.id, (now) => _choosing(now, part, fromPhone.isEmpty && form.values[part] == value ? '' : value));
    }
  }

  void measure(SurfaceId id, PartId part, Measured measured) => _set(id, (form) => form.measuring(part, measured));

  Future<void> takeOut(PartId part, LineRef ref) async {
    if (_now case _Open(:final form) when !form.going) {
      final line = form.linesOf(part).where((one) => one.ref == ref).firstOrNull;
      if (line == null) return;
      final name = switch (line.stage) {
        OnTheBox(:final name) => name,
        GettingReady() || WaitingToBeSent() || BeingSent() => const BoxFileName(''),
      };
      _unlist(form.id, part, ref);
      _sendings.remove(ref)?.stop();
      if (name.value.isNotEmpty) _set(form.id, (form) => _without(form, part, name));
      await _drop(form.id, {'name': name.value, 'ref': ref.value});
    }
  }

  Future<void> _send(OpenForm form, PartId button, Map<PartId, Object?> sent) async {
    _set(form.id, (form) => form.sending(now: true));
    _notices.quiet();
    final answer = await _box.send(const BoxPath('/api/chat/form'), {'id': form.id.value, 'message': _rules.tapped(form.message, button, sent, _clock.now())});
    _set(form.id, (form) => form.sending(now: false).forgettingSecrets());
    await _conversation.read();
    switch (answer) {
      case Trouble(:final words):
        if (!_isOpen(form.id)) return _notices.wrong(words);
        _set(form.id, (form) => form.sayingBelow(words));
        _events.add(LookAtPart(button));
      case Given(:final value) when value.flag('off'):
        _notices.say(value.text('message'));
      case Given():
        return;
    }
  }

  Future<(BoxFileName name, PhotoStage stage, String words)> _sendPhoto(SurfaceId id, PartId part, PhoneFile file) async {
    switch (await _photos.redraw(file, longest: _longestForPage)) {
      case Unreadable():
        return (const BoxFileName(''), const NoPhoto(), "This phone can't read that photo. Pick another.");
      case Redrawn(file: final drawn, :final bytes):
        final to = BoxPath('/api/chat/photo?${_query({'form': id.value, 'part': part.value})}');
        return switch (await _photos.send(drawn, to: to, type: 'image/jpeg').events.last) {
          Sent(:final name) => (name, PhotoShown(bytes), ''),
          NotSent(:final words) => (const BoxFileName(''), const NoPhoto(), words),
          SendingLost() || SendingStopped() || SentSoFar() => (const BoxFileName(''), const NoPhoto(), "The photo didn't get to the box. Pick it again."),
        };
    }
  }

  Future<String> _sendOne(SurfaceId id, PartId part, PhoneFile file, FileLine line) async {
    if (_countOf(id, part) >= _rules.mostFiles) return 'A form takes at most ${_rules.mostFiles} files.';
    final isPhoto = file.isImage || _rules.kindOf(line.called) == MediaKind.photo;
    final (called, body, words) = await _ready(id, part, file, line, isPhoto: isPhoto);
    if (words.isNotEmpty) return words;
    final why = _rules.fileWrong(called, body.size);
    if (why.isNotEmpty) return why;
    if (!isPhoto) {
      final shape = await _photos.shapeOfVideo(file);
      _line(id, part, line.ref, (line) => line.shaped(shape));
    }
    await _lookWhichWay();
    if (!_isListed(id, part, line.ref)) return '';
    _line(id, part, line.ref, (line) => line.at(const WaitingToBeSent()));
    return _upload(id, part, line.ref, body, called);
  }

  Future<(PhoneFileName called, PhoneFile body, String words)> _ready(SurfaceId id, PartId part, PhoneFile file, FileLine line, {required bool isPhoto}) async {
    if (!isPhoto) return (line.called, file, '');
    switch (await _photos.redraw(file, longest: _longestForTv)) {
      case Unreadable():
        return (line.called, file, "This phone can't read that photo. Pick another.");
      case Redrawn(file: final drawn, :final bytes, :final shape):
        _line(id, part, line.ref, (line) => line.shaped(shape).showing(PhotoThumb(bytes)));
        return (PhoneFileName('${line.called.replaceFirst(RegExp(r'\.[^.]*$'), '')}.jpg'), drawn, '');
    }
  }

  Future<String> _upload(SurfaceId id, PartId part, LineRef ref, PhoneFile body, PhoneFileName called) async {
    final to = BoxPath('/api/chat/file?${_query({'form': id.value, 'part': part.value, 'ref': ref.value, 'name': called})}');
    final sending = _photos.send(body, to: to, type: 'application/octet-stream');
    _sendings[ref] = sending;
    final words = await sending.events.map((event) => _follow(id, part, ref, event)).last;
    _sendings.remove(ref);
    return _isListed(id, part, ref) ? words : '';
  }

  String _follow(SurfaceId id, PartId part, LineRef ref, SendingEvent event) {
    switch (event) {
      case SentSoFar(:final percent):
        _line(id, part, ref, (line) => line.at(BeingSent(percent)));
        return '';
      case Sent(:final name):
        _isListed(id, part, ref) ? _arrived(id, part, ref, name) : unawaited(_drop(id, {'name': name.value}));
        return '';
      case NotSent(:final words):
        return words;
      case SendingLost():
        return "It didn't get to the box. Pick it again.";
      case SendingStopped():
        return '';
    }
  }

  void _arrived(SurfaceId id, PartId part, LineRef ref, BoxFileName name) {
    _line(id, part, ref, (line) => line.at(OnTheBox(name)));
    _set(
      id,
      (form) => _partOf(form, part).picksOne
          ? _choosing(form, part, name.value).listing(part, [...form.linesOf(part).where((line) => line.ref == ref)])
          : form.holding(part, [..._namesOf(form, part), name.value]),
    );
  }

  OpenForm _without(OpenForm form, PartId part, BoxFileName name) {
    if (!_partOf(form, part).picksOne) return form.holding(part, _namesOf(form, part).where((one) => one != name.value).toList());
    return form.values[part] == name.value ? _choosing(form, part, '') : form;
  }

  OpenForm _choosing(OpenForm form, PartId part, String value) {
    final chosen = form.holding(part, value).reading(part, const NotRead());
    final picker = _partOf(form, part);
    if (picker.mover.value.isEmpty) return chosen;
    return chosen.holding(picker.mover, value.isEmpty ? _rules.startOf(_partOf(form, picker.mover), form.message.data) : picker.value['middle']);
  }

  void _readPhotos() {
    if (_now case _Open(:final form) when !form.going) {
      for (final part in form.unread) {
        unawaited(_readPhoto(form.id, part, BoxFileName(form.chosenAt(part))));
      }
    }
  }

  Future<void> _readPhoto(SurfaceId id, PartId part, BoxFileName name) async {
    final isAfterLoss = switch (_now) {
      _Open(:final form) => form.readingOf(part) is AnswerLost,
      _None() => false,
    };
    _set(id, (form) => form.reading(part, BeingRead(isAfterLoss: isAfterLoss)));
    final answer = await _box.send(const BoxPath('/api/chat/form/read'), {'id': id.value, 'part': part.value, 'name': name.value});
    _set(
      id,
      (form) => switch (answer) {
        _ when !form.isReading(part, name) => form,
        _ when form.going => form.reading(part, const NotRead()),
        Given(:final value) => form.filledFrom(part, _foundIn(value, form)),
        Refused(:final words) => form.reading(part, NotReadable(words)),
        OutOfReach() => form.reading(part, const AnswerLost()),
      },
    );
    if (answer is OutOfReach && !isAfterLoss && _isOpen(id)) await _conversation.read();
  }

  FoundOnPhoto _foundIn(Json answer, OpenForm form) {
    final values = answer.inside('values');
    final missing = answer.texts('missing');
    return FoundOnPhoto(
      values: {
        for (final part in form.message.parts)
          if (values.containsKey(part.id.value)) part.id: values.text(part.id.value),
      },
      missing: [
        for (final part in form.message.parts)
          if (missing.contains(part.id.value)) part.id,
      ],
    );
  }

  Future<void> _drop(SurfaceId id, Json what) async {
    await _box.send(const BoxPath('/api/chat/file/drop'), {'form': id.value, ...what});
  }

  Future<void> _lookWhichWay() async {
    if (await _box.read(const BoxPath('/api/screen')) case Given(:final value)) {
      _events.add(TvFaces(Shape.values.firstWhere((one) => one.name == value.text('orientation'), orElse: () => Shape.unknown)));
    }
  }

  void _heard(ConversationEvent event) {
    switch (event) {
      case TalkRead(talk: Talk(form: BoxForm(:final message, :final picked))) when !_isOpen(message.id):
        _letGo();
        _open(message, picked);
        _readPhotos();
      case TalkRead(talk: Talk(form: NoForm())) || NoTalk():
        _letGo();
        _kept.forget(KeptName.form);
        if (_now is _Open) {
          _now = const _None();
          _events.add(const FormGone());
        }
      case TalkRead():
        _readPhotos();
      case QuestionCanBeAnswered() || WorkChanged() || WordsTaken() || WordsPut() || TypingChanged() || TapRefused():
        return;
    }
  }

  void _letGo() {
    for (final sending in [..._sendings.values]) {
      sending.stop();
    }
    _sendings.clear();
  }

  void _open(SurfaceMessage message, List<BoxFile> picked) {
    final held = _heldFor(message.id);
    final values = held.inside('values');
    final files = held.inside('files');
    final parts = [...message.parts.where(_rules.hasValue)];
    final filePickers = [...parts.where((part) => part.kind == 'FilePicker' || part.picksOne)];
    final form = OpenForm(
      message: message,
      values: {
        for (final part in parts)
          part.id: part.kind == 'FilePicker'
              ? [
                  for (final file in picked)
                    if (file.part == part.id) file.name.value,
                ]
              : part.picksOne
              ? _chosenOf(part, picked, values)
              : values.containsKey(part.id.value)
              ? values[part.id.value]
              : _rules.startOf(part, message.data),
      },
      typed: {for (final part in held.texts('typed')) PartId(part)},
      wrong: const {},
      lines: {
        for (final part in filePickers)
          part.id: [
            for (final file in picked)
              if (file.part == part.id && (!part.picksOne || _chosenOf(part, picked, values) == file.name.value)) _lineFor(file, files),
          ],
      },
      photos: {
        for (final part in parts)
          if (part.kind == 'PhotoPicker' && '${values[part.id.value] ?? ''}'.isNotEmpty) part.id: const PhotoOnBox(),
      },
      measured: const {},
      readings: const {},
      picking: const {},
      sendingFiles: 0,
      going: false,
      closing: false,
      said: '',
    );
    _take(form);
    if (picked.isNotEmpty) unawaited(_lookWhichWay());
  }

  String _chosenOf(Part part, List<BoxFile> picked, Json held) {
    final fromPhone = [
      for (final file in picked)
        if (file.part == part.id) file.name.value,
    ];
    if (!held.containsKey(part.id.value)) return fromPhone.lastOrNull ?? '';
    final value = held.text(part.id.value);
    return fromPhone.contains(value) || part.value.maps('options').any((option) => option.text('value') == value) ? value : '';
  }

  FileLine _lineFor(BoxFile file, Json files) {
    final held = files.inside(file.name.value);
    final called = held.text('called').isEmpty ? file.called : PhoneFileName(held.text('called'));
    return FileLine(
      ref: _newRef(),
      called: called.isEmpty ? const PhoneFileName('A file you picked') : called,
      shape: Shape.values.firstWhere((one) => one.name == held.text('shape'), orElse: () => Shape.unknown),
      thumb: const NoThumb(),
      stage: OnTheBox(file.name),
    );
  }

  FileLine _lineOf(PhoneFile file) => FileLine(
    ref: _newRef(),
    called: file.name.isEmpty ? const PhoneFileName('A file') : file.name,
    shape: Shape.unknown,
    thumb: const NoThumb(),
    stage: const GettingReady(),
  );

  LineRef _newRef() => LineRef([for (var i = 0; i < 11; i++) _random.nextInt(36).toRadixString(36)].join());

  Json _heldFor(SurfaceId id) {
    if (_kept.read(KeptName.form) case Held(:final text)) {
      try {
        if (jsonDecode(text) case final Map<String, Object?> held when held.text('id') == id.value) return held;
      } on FormatException {
        return const {};
      }
    }
    return const {};
  }

  Object? _valueNow(OpenForm form, PartId part) => _rules.valueOf(_partOf(form, part), form.values[part]);

  Part _partOf(OpenForm form, PartId part) => form.message.parts.firstWhere((one) => one.id == part);

  List<String> _namesOf(OpenForm form, PartId part) => switch (form.values[part]) {
    final List<Object?> names => [...names.whereType<String>()],
    _ => const [],
  };

  int _countOf(SurfaceId id, PartId part) => switch (_now) {
    _Open(:final form) when form.id == id => _namesOf(form, part).length,
    _ => 0,
  };

  bool _hasPhoto(SurfaceId id, PartId part) => switch (_now) {
    _Open(:final form) when form.id == id => '${form.values[part] ?? ''}'.isNotEmpty,
    _ => false,
  };

  bool _isOpen(SurfaceId id) => switch (_now) {
    _Open(:final form) => form.id == id,
    _None() => false,
  };

  bool _canPick(SurfaceId id, PartId part) => switch (_now) {
    _Open(:final form) => form.id == id && !form.going && !form.picking.contains(part),
    _None() => false,
  };

  bool _isListed(SurfaceId id, PartId part, LineRef ref) => switch (_now) {
    _Open(:final form) => form.id == id && form.linesOf(part).any((line) => line.ref == ref),
    _None() => false,
  };

  void _unlist(SurfaceId id, PartId part, LineRef ref) => _set(id, (form) => form.listing(part, [...form.linesOf(part).where((line) => line.ref != ref)]));

  void _line(SurfaceId id, PartId part, LineRef ref, FileLine Function(FileLine line) how) =>
      _set(id, (form) => form.listing(part, [for (final line in form.linesOf(part)) line.ref == ref ? how(line) : line]));

  void _set(SurfaceId id, OpenForm Function(OpenForm form) how) {
    if (_now case _Open(:final form) when form.id == id) _take(how(form));
  }

  void _take(OpenForm form) {
    _now = _Open(form);
    _kept.keep(KeptName.form, jsonEncode(form.toMap()));
    _events.add(FormChanged(form));
  }

  String _query(Map<String, String> given) => given.entries.map((one) => '${one.key}=${Uri.encodeComponent(one.value)}').join('&');
}
