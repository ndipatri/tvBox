import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../a2ui/drawn.dart';
import '../../a2ui/drawn_part.dart';
import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../box/domain/box.dart';
import '../../box/domain/json.dart';
import '../../box/domain/surface_message.dart';
import '../../pictures/ui/box_picture.dart';
import '../../pictures/ui/small_picture.dart';
import '../domain/talk.dart';
import 'conversation_notifier.dart';

final class MessageView extends StatelessWidget {
  final Message message;
  final bool isLast;
  final void Function() onGrew;

  const MessageView({super.key, required this.message, required this.isLast, required this.onGrew});

  @override
  Widget build(BuildContext context) => switch (message) {
    WordsMessage(:final who, :final text, :final pictures) => Align(
      alignment: who == Speaker.you ? Alignment.centerRight : Alignment.centerLeft,
      child: Padding(
        padding: who == Speaker.you ? const EdgeInsets.only(left: 48) : const EdgeInsets.only(right: 48),
        child: _Bubble(
          color: who == Speaker.you ? context.colors.primaryContainer : context.colors.surfaceContainer,
          children: [
            if (text.isNotEmpty) _Words(words: text, isNew: isLast && who != Speaker.you, dim: who == Speaker.box),
            for (final picture in pictures)
              BoxPicture(
                key: ValueKey(picture.id),
                path: pathOf(picture),
                turned: picture.turned,
                highest: MediaQuery.sizeOf(context).height * 0.6,
                onShown: onGrew,
              ),
          ],
        ),
      ),
    ),
    ListMessage(:final text, :final list) => _Bubble(
      color: context.colors.surfaceContainer,
      children: [
        if (text.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _Words(words: text, isNew: isLast, dim: false),
          ),
        _ListDrawn(list: list),
      ],
    ),
  };
}

BoxPath pathOf(BoxPictureRef picture) => BoxPath('/api/chat/picture/${picture.id}');

final class _Bubble extends StatelessWidget {
  final Color color;
  final List<Widget> children;

  const _Bubble({required this.color, required this.children});

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(14)),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
    ),
  );
}

final class _Words extends StatelessWidget {
  final String words;
  final bool isNew;
  final bool dim;

  const _Words({required this.words, required this.isNew, required this.dim});

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    liveRegion: isNew,
    child: Text(words, style: dim ? TextStyle(color: context.colors.onSurfaceVariant) : null),
  );
}

final class _ListDrawn extends StatelessWidget {
  final SurfaceMessage list;

  const _ListDrawn({required this.list});

  @override
  Widget build(BuildContext context) {
    final conversation = context.watch<ConversationNotifier>();
    final theme = Theme.of(context);
    final bold = theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600);
    return Theme(
      data: theme.copyWith(textTheme: theme.textTheme.copyWith(bodyMedium: bold)),
      child: Drawn(
        message: list,
        values: const {},
        wrong: const {},
        off: {
          for (final button in list.kind('Button'))
            if (!conversation.canTapList(plays: button.eventName == 'play')) button.id,
        },
        looks: const Stream.empty(),
        parts: {'Button': _button, 'Image': _picture},
        broken: "This list can't be shown.",
        gap: 8,
        onChanged: _nothing,
        onTap: (button) => unawaited(conversation.tapList(list.id, button)),
      ),
    );
  }

  Widget _button(DrawnPart part) => _ListButton(part: part, words: list.parts.firstWhere((one) => one.id == part.part.child).value.text('text'));

  Widget _picture(DrawnPart part) => SmallPicture(path: BoxPath(part.part.value.text('url')), name: part.part.value.text('description'));

  void _nothing(PartId part, Object? value) {}
}

final class _ListButton extends StatelessWidget {
  static const _red = Color(0xffff6b6b);
  static const _redLine = Color(0xff7a3a3a);

  final DrawnPart part;
  final String words;

  const _ListButton({required this.part, required this.words});

  @override
  Widget build(BuildContext context) => OutlinedButton(
    style: words.toLowerCase() == 'delete'
        ? OutlinedButton.styleFrom(
            foregroundColor: _red,
            side: const BorderSide(color: _redLine),
          )
        : null,
    onPressed: part.off ? null : lettingGo(part.tap),
    child: Text(words, style: const TextStyle(fontSize: 16)),
  );
}
