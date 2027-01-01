import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../app/let_go.dart';
import '../domain/talk.dart';
import 'conversation_notifier.dart';

final class SuggestionButtons extends StatelessWidget {
  final List<Suggestion> suggestions;

  const SuggestionButtons(this.suggestions, {super.key});

  @override
  Widget build(BuildContext context) => Wrap(spacing: 8, runSpacing: 8, children: [for (final suggestion in suggestions) _SuggestionButton(suggestion)]);
}

final class _SuggestionButton extends StatelessWidget {
  static final ButtonStyle _style = OutlinedButton.styleFrom(
    minimumSize: const Size(48, 48),
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
    textStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 16, height: 1.25),
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
  );

  final Suggestion suggestion;

  const _SuggestionButton(this.suggestion);

  @override
  Widget build(BuildContext context) => OutlinedButton(
    style: _style,
    onPressed: lettingGo(() => unawaited(context.read<ConversationNotifier>().askSuggestion(suggestion))),
    child: Text(suggestion.value),
  );
}
