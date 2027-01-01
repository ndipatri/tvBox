import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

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
    settings: Settings(company: companies.first.id, model: companies.first.models.first.id, limit: const Dollars(2)),
  );

  @override
  State<SetUpScreen> createState() => _SetUpScreenState();
}

final class _SetUpScreenState extends State<SetUpScreen> {
  final TextEditingController _key = TextEditingController();
  final TextEditingController _pin = TextEditingController();
  final TextEditingController _was = TextEditingController();
  late final TextEditingController _limit = TextEditingController(text: '${widget.settings.limit.value}');
  late CompanyId _companyId = widget.settings.company;
  late ModelId _modelId = widget.settings.model;

  @override
  void dispose() {
    _key.dispose();
    _pin.dispose();
    _was.dispose();
    _limit.dispose();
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
              'What you type, what the box answers, and pictures of the TV, of the photos on the box and of the pages it hosts can be sent to this company.',
            ),
            WebLink('What it keeps', onTap: () => _open(company.dataPage)),
            const _Hint("The box keeps what is said in the chat for 90 days, so its owner can look back at it. Pictures aren't kept."),
            const _Hint('The company charges your account there for use: from under a cent to about 20 cents a request, by model.'),
            const Heading('2. Get a key', level: HeadingLevel.part),
            WebLink("Open ${company.name}'s page for keys", onTap: () => _open(company.keysPage)),
            _Hint('${company.limitHint} The key should have a limit of its own there, so it can never cost more than that.'.trimLeft()),
            PlainField(label: 'The key', kind: FieldKind.secret, longest: 500, controller: _key, onSubmitted: _ignore),
            if (_changing && company.id == widget.settings.company) const _Hint('Leave this empty to keep the key the box has.'),
            const _Hint(
              'The key is sent over your home Wi-Fi to the box once, without the encryption websites use. Do this at home, not on a Wi-Fi you share with strangers.',
            ),
            const Heading('3. Choose a PIN and a limit', level: HeadingLevel.part),
            if (_changing) PlainField(label: 'The PIN now', kind: FieldKind.digits, longest: 12, controller: _was, onSubmitted: _ignore),
            PlainField(
              label: _changing ? 'A new PIN, 6 to 12 digits, or empty to keep it' : 'PIN, 6 to 12 digits',
              kind: FieldKind.digits,
              longest: 12,
              controller: _pin,
              onSubmitted: _ignore,
            ),
            const _Hint('Any other phone needs it to use the chat.'),
            PlainField(label: 'The most to spend a day, in dollars', kind: FieldKind.amount, longest: 6, controller: _limit, onSubmitted: _ignore),
            FilledButton(onPressed: off ? null : lettingGo(_save), child: Text(_changing ? 'Save' : 'Set up the chat')),
            if (_changing) ...[
              OutlinedButton(onPressed: off ? null : lettingGo(_leave), child: const Text('Back to the chat')),
              OutlinedButton(onPressed: off ? null : lettingGo(_takeOff), child: const Text('Take the chat off this box')),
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

  Choices get _choices => Choices(
    settings: Settings(company: _company.id, model: _model.id, limit: Dollars.typed(_limit.text)),
    key: ApiKey(_key.text),
    pin: Pin(_pin.text),
  );

  void _ignore(String text) {}

  void _pickCompany(String id) => setState(() {
    _companyId = CompanyId(id);
    _modelId = _company.models.first.id;
  });

  void _pickModel(String id) => setState(() => _modelId = ModelId(id));

  void _open(Uri address) => context.read<AccessNotifier>().open(address);

  void _leave() => unawaited(context.read<AccessNotifier>().leaveSettings());

  void _takeOff() => unawaited(context.read<AccessNotifier>().takeOff(was: Pin(_was.text)));

  void _save() {
    final access = context.read<AccessNotifier>();
    unawaited(_changing ? access.change(_choices, was: Pin(_was.text)) : access.setUp(_choices));
  }
}

final class _Hint extends StatelessWidget {
  final String words;

  const _Hint(this.words);

  @override
  Widget build(BuildContext context) => Text(words, style: context.letters.bodySmall);
}
