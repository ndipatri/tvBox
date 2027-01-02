import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../app/add_photos_link.dart';
import '../../app/heading.dart';
import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../app/menu.dart';
import '../../app/plain_field.dart';
import '../../app/sheet.dart';
import '../../app/web_link.dart';
import '../../notices/ui/notice_line.dart';
import '../domain/company.dart';
import 'access_notifier.dart';

enum SetUpKind { first, change }

final class SetUpScreen extends StatefulWidget {
  final SetUpKind kind;
  final List<Company> companies;
  final Settings settings;

  const SetUpScreen({super.key, required this.kind, required this.companies, required this.settings});

  factory SetUpScreen.first(List<Company> companies) => SetUpScreen(
    key: const ValueKey(SetUpKind.first),
    kind: SetUpKind.first,
    companies: companies,
    settings: Settings(company: companies.first.id, model: companies.first.models.first.id, limit: const Dollars(2), questions: const QuestionCount(50)),
  );

  @override
  State<SetUpScreen> createState() => _SetUpScreenState();
}

final class _SetUpScreenState extends State<SetUpScreen> {
  final TextEditingController _key = TextEditingController();
  late final TextEditingController _limit = TextEditingController(text: '${widget.settings.limit.value}');
  late final TextEditingController _questions = TextEditingController(text: '${widget.settings.questions.value}');
  late CompanyId _companyId = widget.settings.company;
  late ModelId _modelId = widget.settings.model;
  bool _askedToTakeOff = false;

  @override
  void dispose() {
    _key.dispose();
    _limit.dispose();
    _questions.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final company = _company;
    final off = context.watch<AccessNotifier>().working;
    return Sheet(
      children: [
        Heading(_changing ? 'Settings' : 'Set up the chat', level: HeadingLevel.page),
        Text(
          'Ask this TV box for things in your own words, such as "Play Christmas for an hour". This is for the box\'s owner to set up.',
          style: TextStyle(color: context.colors.onSurfaceVariant),
        ),
        const AddPhotosLink(),
        Panel(
          children: [
            const Heading('1. Pick the AI', level: HeadingLevel.part),
            Menu(
              label: 'Company',
              heading: 'Company',
              picked: company.id.value,
              options: [for (final one in widget.companies) MenuOption(value: one.id.value, label: one.name)],
              onPicked: _pickCompany,
            ),
            Menu(
              label: 'Model',
              heading: 'Model',
              picked: _model.id.value,
              options: [for (final one in company.models) MenuOption(value: one.id.value, label: one.name)],
              onPicked: _pickModel,
            ),
            _Hint(_model.about),
            const _Hint(
              'What you type, what the box answers, and pictures of the TV, of the photos on the box and of the pages it hosts can be sent to this company. So can the last questions anyone asked, for the suggestions.',
            ),
            WebLink('What it keeps', onTap: () => _open(company.dataPage)),
            const _Hint(
              "The box keeps what is said in the chat for 90 days, so its owner can look back at it. Pictures aren't kept. The suggestions everyone sees are made from what was asked.",
            ),
            const _Hint('The company charges your account there for use: from under a cent to about 20 cents a request, by model.'),
            const Heading('2. Get a key', level: HeadingLevel.part),
            WebLink("Open ${company.name}'s page for keys", onTap: () => _open(company.keysPage)),
            _Hint('${company.limitHint} The key should have a limit of its own there, so it can never cost more than that.'.trimLeft()),
            PlainField(label: 'The key', kind: FieldKind.secret, longest: 500, controller: _key, onSubmitted: _ignore),
            if (_changing && company.id == widget.settings.company) const _Hint('Leave this empty to keep the key the box has.'),
            const _Hint(
              'The key is sent over your home Wi-Fi to the box once, without the encryption websites use. Do this at home, not on a Wi-Fi you share with strangers.',
            ),
            const Heading('3. Choose a limit', level: HeadingLevel.part),
            PlainField(label: 'The most to spend a day, in dollars', kind: FieldKind.amount, longest: 6, controller: _limit, onSubmitted: _ignore),
            _Hint("Anyone on your Wi-Fi can use the chat, and change these settings. Only the key's own limit at ${company.name} is out of their reach."),
            PlainField(label: 'Questions to make suggestions from', kind: FieldKind.count, longest: 3, controller: _questions, onSubmitted: _ignore),
            const _Hint('How many of the last ones: 10 to 200, or 0 for no suggestions.'),
            FilledButton(onPressed: off ? null : lettingGo(_save), child: Text(_changing ? 'Save' : 'Set up the chat')),
            if (_changing) ...[
              OutlinedButton(onPressed: off ? null : lettingGo(_leave), child: const Text('Back to the chat')),
              if (_askedToTakeOff)
                _TakeOffQuestion(working: off, onYes: _takeOff, onNo: _keepIt)
              else
                OutlinedButton(onPressed: off ? null : lettingGo(_askToTakeOff), child: const Text('Take the chat off this box')),
            ],
          ],
        ),
        const NoticeLine(),
      ],
    );
  }

  bool get _changing => widget.kind == SetUpKind.change;

  Company get _company => widget.companies.firstWhere((company) => company.id == _companyId, orElse: () => widget.companies.first);

  AiModel get _model => _company.models.firstWhere((model) => model.id == _modelId, orElse: () => _company.models.first);

  Settings get _settings =>
      Settings(company: _company.id, model: _model.id, limit: Dollars.typed(_limit.text), questions: QuestionCount.typed(_questions.text));

  Choices get _choices => switch (widget.kind) {
    SetUpKind.first => FirstChoices(settings: _settings, key: ApiKey(_key.text)),
    SetUpKind.change => ChangedChoices(settings: _settings, was: widget.settings, key: ApiKey(_key.text)),
  };

  void _ignore(String text) {}

  void _pickCompany(String id) => setState(() {
    _companyId = CompanyId(id);
    _modelId = _company.models.first.id;
  });

  void _pickModel(String id) => setState(() => _modelId = ModelId(id));

  void _open(Uri address) => context.read<AccessNotifier>().open(address);

  void _leave() => unawaited(context.read<AccessNotifier>().leaveSettings());

  void _askToTakeOff() => setState(() => _askedToTakeOff = true);

  void _keepIt() => setState(() => _askedToTakeOff = false);

  void _takeOff() => unawaited(context.read<AccessNotifier>().takeOff());

  void _save() => unawaited(context.read<AccessNotifier>().setUp(_choices));
}

final class _TakeOffQuestion extends StatelessWidget {
  final bool working;
  final VoidCallback onYes;
  final VoidCallback onNo;

  const _TakeOffQuestion({required this.working, required this.onYes, required this.onNo});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 10,
    children: [
      Semantics(
        container: true,
        liveRegion: true,
        child: const Text('Take the chat off this box? Its key is deleted, and nobody can ask until it is set up again.'),
      ),
      Row(
        spacing: 10,
        children: [
          Expanded(
            child: FilledButton(onPressed: working ? null : lettingGo(onYes), child: const Text('Yes')),
          ),
          Expanded(
            child: OutlinedButton(onPressed: working ? null : lettingGo(onNo), child: const Text('No')),
          ),
        ],
      ),
    ],
  );
}

final class _Hint extends StatelessWidget {
  final String words;

  const _Hint(this.words);

  @override
  Widget build(BuildContext context) => Text(words, style: context.letters.bodySmall);
}
