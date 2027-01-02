import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../access/ui/access_notifier.dart';
import '../../app/add_photos_link.dart';
import '../../app/heading.dart';
import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../forms/ui/form_card.dart';
import '../../forms/ui/forms_notifier.dart';
import '../../notices/ui/notice_line.dart';
import '../../pictures/ui/viewed.dart';
import '../domain/conversation_event.dart';
import '../domain/talk.dart';
import 'ask_bar.dart';
import 'conversation_notifier.dart';
import 'copying_area.dart';
import 'message_view.dart';
import 'question_card.dart';
import 'suggestion_buttons.dart';

final class TalkScreen extends StatelessWidget {
  const TalkScreen({super.key});

  @override
  Widget build(BuildContext context) => switch (context.watch<ConversationNotifier>().state) {
    NotRead() => const Padding(padding: EdgeInsets.all(16), child: NoticeLine()),
    TalkOpen(:final talk) => Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: widest),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _TopBar(talk: talk),
            Expanded(child: _Said(talk: talk)),
            AskBar(talk: talk),
          ],
        ),
      ),
    ),
  };
}

final class _TopBar extends StatelessWidget {
  final Talk talk;

  const _TopBar({required this.talk});

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 8, 8, 4),
    child: Row(
      children: [
        const Expanded(child: Heading('Ask the box', level: HeadingLevel.page)),
        TextButton(
          onPressed: context.watch<ConversationNotifier>().canStartAgain ? lettingGo(() => _startAgain(context)) : null,
          child: const Text('Start again'),
        ),
        TextButton(onPressed: () => _settings(context), child: const Text('Settings')),
      ],
    ),
  );

  void _startAgain(BuildContext context) => unawaited(context.read<ConversationNotifier>().startAgain());

  void _settings(BuildContext context) => context.read<AccessNotifier>().openSettings(talk.settings);
}

final class _WhoReads extends StatelessWidget {
  const _WhoReads();

  @override
  Widget build(BuildContext context) => Row(
    spacing: 12,
    children: [
      Expanded(
        child: Text(
          "The box's owner can read what is said here, for 90 days. The suggestions everyone sees are made from what was asked.",
          style: context.letters.bodySmall,
        ),
      ),
      const AddPhotosLink(),
    ],
  );
}

final class _Said extends StatefulWidget {
  final Talk talk;

  const _Said({required this.talk});

  @override
  State<_Said> createState() => _SaidState();
}

final class _SaidState extends State<_Said> {
  static const double _below = 16;

  final ScrollController _scroll = ScrollController();
  final GlobalKey _formAt = GlobalKey();
  final GlobalKey _lastAt = GlobalKey();
  late final StreamSubscription<News> _news;

  @override
  void initState() {
    super.initState();
    _news = context.read<ConversationNotifier>().news.listen(_came);
    _came(_first);
  }

  @override
  void dispose() {
    unawaited(_news.cancel());
    _scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final talk = widget.talk;
    final suggestions = context.watch<ConversationNotifier>().suggestions;
    return Viewed(
      child: LayoutBuilder(
        builder: (context, room) => SingleChildScrollView(
          controller: _scroll,
          reverse: _isNew,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, _below),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: max(0, room.maxHeight - _below)),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 12,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 12,
                  children: [
                    const _WhoReads(),
                    CopyingArea(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        spacing: 12,
                        children: [
                          for (final (index, message) in talk.messages.indexed)
                            Column(
                              key: ValueKey((talk.id, index)),
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                if (index == talk.messages.length - 1) SizedBox(key: _lastAt),
                                MessageView(key: const ValueKey('message'), message: message, isLast: index == talk.messages.length - 1, onGrew: _grew),
                              ],
                            ),
                        ],
                      ),
                    ),
                    if (talk.question case final OpenQuestion question) QuestionCard(key: ValueKey(question.id), question: question, onGrew: _grew),
                    switch (context.watch<FormsNotifier>().state) {
                      FormNow(:final form) => FormCard(key: _formAt, form: form),
                      NoFormNow() => const SizedBox.shrink(),
                    },
                  ],
                ),
                if (suggestions.isNotEmpty) SuggestionButtons(suggestions),
              ],
            ),
          ),
        ),
      ),
    );
  }

  bool get _isNew => widget.talk.messages.isEmpty && widget.talk.form is NoForm;

  News get _first => switch (widget.talk) {
    Talk(form: BoxForm()) => News.form,
    Talk(endsInList: true) => News.list,
    _ => News.words,
  };

  void _came(News news) {
    if (news != News.nothing) unawaited(_goTo(news));
  }

  void _grew() {
    if (widget.talk case Talk(form: NoForm(), endsInList: false)) unawaited(_goTo(News.words));
  }

  Future<void> _goTo(News news) async {
    await WidgetsBinding.instance.endOfFrame;
    if (!mounted || !_scroll.hasClients) return;
    final at = switch (news) {
      News.form => _formAt.currentContext,
      News.list => _lastAt.currentContext,
      News.words || News.nothing => null,
    };
    if (at case final BuildContext at when at.mounted) return Scrollable.ensureVisible(at);
    _scroll.jumpTo(_isNew ? _scroll.position.minScrollExtent : _scroll.position.maxScrollExtent);
  }
}
