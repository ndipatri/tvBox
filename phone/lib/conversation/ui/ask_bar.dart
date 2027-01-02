import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../notices/ui/notice_line.dart';
import '../domain/talk.dart';
import 'conversation_notifier.dart';

final class AskBar extends StatefulWidget {
  final Talk talk;

  const AskBar({super.key, required this.talk});

  @override
  State<AskBar> createState() => _AskBarState();
}

final class _AskBarState extends State<AskBar> {
  static const _asks = 'What would you like?';
  static const _longest = 2000;

  late final TextEditingController _words = TextEditingController(text: context.read<ConversationNotifier>().typed);
  late final FocusNode _focus = FocusNode(onKeyEvent: _key);
  late final StreamSubscription<String> _taken;
  late final StreamSubscription<String> _put;
  int _emptied = 0;

  @override
  void initState() {
    super.initState();
    _taken = context.read<ConversationNotifier>().taken.listen(_clear);
    _put = context.read<ConversationNotifier>().put.listen(_fill);
  }

  @override
  void dispose() {
    unawaited(_taken.cancel());
    unawaited(_put.cancel());
    _words.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final talk = widget.talk;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (talk.isDoing)
            Semantics(
              container: true,
              liveRegion: true,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Text(talk.doing, style: TextStyle(color: context.colors.onSurfaceVariant)),
              ),
            ),
          const NoticeLine(),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            spacing: 10,
            children: [
              Expanded(
                key: ValueKey(_emptied),
                child: Semantics(
                  label: _asks,
                  child: TextField(
                    controller: _words,
                    focusNode: _focus,
                    autofillHints: null,
                    minLines: 1,
                    maxLines: 5,
                    keyboardType: TextInputType.multiline,
                    inputFormatters: [LengthLimitingTextInputFormatter(_longest)],
                    decoration: const InputDecoration(hint: ExcludeSemantics(child: Text(_asks))),
                    onChanged: context.read<ConversationNotifier>().holdTyped,
                  ),
                ),
              ),
              FilledButton(onPressed: context.watch<ConversationNotifier>().canAsk ? lettingGo(_ask) : null, child: const Text('Ask')),
            ],
          ),
          if (talk.spent.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(talk.spent, style: context.letters.bodySmall),
            ),
        ],
      ),
    );
  }

  KeyEventResult _key(FocusNode node, KeyEvent event) {
    final sends =
        event is KeyDownEvent &&
        event.logicalKey == LogicalKeyboardKey.enter &&
        !HardwareKeyboard.instance.isShiftPressed &&
        _words.value.composing.isCollapsed;
    if (!sends) return KeyEventResult.ignored;
    if (context.read<ConversationNotifier>().canAsk) _ask();
    return KeyEventResult.handled;
  }

  void _ask() => unawaited(context.read<ConversationNotifier>().ask(_words.text));

  void _fill(String words) => _words.text = words;

  void _clear(String taken) {
    if (_words.text != taken) return;
    _words.clear();
    if (!_focus.hasFocus) setState(() => _emptied++);
  }
}
