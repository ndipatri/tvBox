import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../a2ui/drawn_part.dart';
import '../../../app/look.dart';
import '../../../box/domain/box.dart';
import '../../../box/domain/json.dart';
import '../../../box/domain/surface_message.dart';
import '../../../pictures/domain/picture_shape.dart';
import '../../../pictures/domain/pictures_hub.dart';
import '../../../pictures/ui/measured_picture.dart';
import '../../../pictures/ui/pictures_notifier.dart';
import '../../../pictures/ui/small_picture.dart';
import '../../domain/media.dart';
import '../../domain/open_form.dart';
import '../forms_notifier.dart';
import 'file_line_view.dart';
import 'labelled.dart';
import 'media_tiles.dart';

final class PictureChoicePart extends StatelessWidget {
  final DrawnPart part;
  final BoxPath now;

  const PictureChoicePart(this.part, {super.key, required this.now});

  @override
  Widget build(BuildContext context) => switch (context.watch<FormsNotifier>().state) {
    NoFormNow() => const SizedBox.shrink(),
    FormNow(:final form) => Labelled(
      part: part,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          _Chosen(part: part.part, form: form, now: now),
          OutlinedButton(
            onPressed: form.picking.contains(part.id) ? null : () => _pick(context),
            child: Text('Pick one from this phone', semanticsLabel: '${part.label}, pick one from this phone'),
          ),
          for (final line in form.linesOf(part.id)) FileLineView(key: ValueKey(line.ref), part: part.id, line: line, note: ''),
          _ReadingWords(form.readingOf(part.id).says),
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (index, section) in MediaSection.of([...part.part.value.maps('options').map(Media.fromMap)]).indexed)
                MediaSectionTiles(
                  key: ValueKey(section.title),
                  title: section.title,
                  media: section.media,
                  picking: PickingOne(picked: [form.chosenAt(part.id)], onChosen: (value) => _choose(context, value)),
                  opensAlone: index == 0 && form.message.kind(part.part.kind).length == 1,
                ),
            ],
          ),
        ],
      ),
    ),
  };

  void _pick(BuildContext context) => unawaited(context.read<FormsNotifier>().pickOne(part.id));

  void _choose(BuildContext context, String value) => context.read<FormsNotifier>().choose(part.id, value);
}

final class _ReadingWords extends StatelessWidget {
  final String words;

  const _ReadingWords(this.words);

  @override
  Widget build(BuildContext context) => words.isEmpty
      ? const SizedBox.shrink()
      : Semantics(
          liveRegion: true,
          container: true,
          child: Text(words, style: TextStyle(color: context.colors.primary, fontSize: 15)),
        );
}

final class _Chosen extends StatelessWidget {
  final Part part;
  final OpenForm form;
  final BoxPath now;

  const _Chosen({required this.part, required this.form, required this.now});

  @override
  Widget build(BuildContext context) {
    final chosen = form.chosenAt(part.id);
    final shape = part.value.number('shape').toDouble();
    final look = _Look(fit: shape > 0 ? BoxFit.cover : BoxFit.contain, alignment: _alignment);
    void measured(PictureShape shape) => context.read<FormsNotifier>().measure(form.id, part.id, Measured(chosen: chosen, shape: shape));
    return switch (form.thumbAt(part.id)) {
      PhotoThumb(:final bytes) => _Room(
        shape: shape,
        child: MeasuredPicture(bytes: bytes, name: 'The one you chose', fit: look.fit, alignment: look.alignment, onMeasured: measured),
      ),
      NoThumb() when form.linesOf(part.id).any((line) => line.isOnTheBox) => const SizedBox.shrink(),
      NoThumb() when chosen.isNotEmpty => _Room(
        shape: shape,
        child: _FromBox(key: ValueKey(chosen), path: smallPictureOf(chosen), name: 'The one you chose', look: look, onMeasured: measured),
      ),
      NoThumb() when part.hasPicture => _Room(
        shape: shape,
        child: _FromBox(key: ValueKey(now), path: now, name: 'The one there now', look: look, onMeasured: measured),
      ),
      NoThumb() => const SizedBox.shrink(),
    };
  }

  Alignment get _alignment {
    if (part.mover.value.isEmpty) return Alignment.center;
    final across = switch (form.values[part.mover]) {
      final num at => at / 50 - 1,
      _ => 0.0,
    };
    return Alignment(across, across);
  }
}

final class _Look {
  final BoxFit fit;
  final Alignment alignment;

  const _Look({required this.fit, required this.alignment});
}

final class _Room extends StatelessWidget {
  final double shape;
  final Widget child;

  const _Room({required this.shape, required this.child});

  @override
  Widget build(BuildContext context) => shape > 0
      ? ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: AspectRatio(aspectRatio: shape, child: child),
        )
      : ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.3),
          child: child,
        );
}

final class _FromBox extends StatefulWidget {
  final BoxPath path;
  final String name;
  final _Look look;
  final void Function(PictureShape shape) onMeasured;

  const _FromBox({super.key, required this.path, required this.name, required this.look, required this.onMeasured});

  @override
  State<_FromBox> createState() => _FromBoxState();
}

final class _FromBoxState extends State<_FromBox> {
  late final PicturesNotifier _pictures = context.read<PicturesNotifier>();

  @override
  void initState() {
    super.initState();
    _pictures.want(widget.path, Wanting.form);
  }

  @override
  void dispose() {
    _pictures.leave(widget.path, Wanting.form);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => switch (context.select((PicturesNotifier pictures) => pictures.shown(widget.path))) {
    NotYet() => const SizedBox(height: 48),
    There(:final bytes) => MeasuredPicture(
      bytes: bytes,
      name: widget.name,
      fit: widget.look.fit,
      alignment: widget.look.alignment,
      onMeasured: widget.onMeasured,
    ),
  };
}
