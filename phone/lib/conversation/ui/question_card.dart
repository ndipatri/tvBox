import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../pictures/ui/box_picture.dart';
import '../domain/talk.dart';
import 'conversation_notifier.dart';
import 'message_view.dart';

final class QuestionCard extends StatelessWidget {
  final OpenQuestion question;
  final void Function() onGrew;

  const QuestionCard({super.key, required this.question, required this.onGrew});

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: context.colors.surfaceContainer,
      border: Border.all(color: context.colors.primary, width: 2),
      borderRadius: BorderRadius.circular(14),
    ),
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          Semantics(container: true, liveRegion: true, child: Text(question.words)),
          if (question.pictures.isNotEmpty)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final picture in question.pictures)
                  BoxPicture(
                    key: ValueKey(picture.id),
                    path: pathOf(picture),
                    turned: picture.turned,
                    highest: MediaQuery.sizeOf(context).height * 0.24,
                    onShown: onGrew,
                  ),
              ],
            ),
          switch (question.answers) {
            YesOrNo() => Row(
              spacing: 10,
              children: [
                Expanded(
                  child: _AnswerButton(question: question.id, reply: Reply.yes, words: 'Yes'),
                ),
                Expanded(
                  child: _AnswerButton(question: question.id, reply: Reply.no, words: 'No'),
                ),
              ],
            ),
            OnlyBothOrNo(:final only, :final both) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 10,
              children: [
                _AnswerButton(question: question.id, reply: Reply.yes, words: only),
                _AnswerButton(question: question.id, reply: Reply.both, words: both),
                _AnswerButton(question: question.id, reply: Reply.no, words: 'No'),
              ],
            ),
          },
        ],
      ),
    ),
  );
}

final class _AnswerButton extends StatelessWidget {
  final QuestionId question;
  final Reply reply;
  final String words;

  const _AnswerButton({required this.question, required this.reply, required this.words});

  @override
  Widget build(BuildContext context) {
    final onPressed = context.watch<ConversationNotifier>().canAnswer ? lettingGo(() => _answer(context)) : null;
    return reply == Reply.no ? OutlinedButton(onPressed: onPressed, child: Text(words)) : FilledButton(onPressed: onPressed, child: Text(words));
  }

  void _answer(BuildContext context) => unawaited(context.read<ConversationNotifier>().answer(question, reply));
}
