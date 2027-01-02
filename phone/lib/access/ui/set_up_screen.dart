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
import '../domain/access_event.dart';
import '../domain/company.dart';
import 'access_notifier.dart';

final class SetUpScreen extends StatefulWidget {
  final NeedsKey needs;

  const SetUpScreen({super.key, required this.needs});

  @override
  State<SetUpScreen> createState() => _SetUpScreenState();
}

final class _SetUpScreenState extends State<SetUpScreen> {
  final TextEditingController _key = TextEditingController();
  final TextEditingController _pin = TextEditingController();
  late CompanyId _companyId = widget.needs.company;

  @override
  void dispose() {
    _key.dispose();
    _pin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final company = _company;
    final companies = widget.needs.companies;
    return Sheet(
      children: [
        const Heading('Set up the chat', level: HeadingLevel.page),
        if (widget.needs.refused.isNotEmpty)
          Text('${widget.needs.refused} Put in a new one.', style: TextStyle(color: context.colors.error))
        else
          Text(
            'Ask this TV box for things in your own words, such as "Play Christmas for an hour". This is for the box\'s owner to set up.',
            style: TextStyle(color: context.colors.onSurfaceVariant),
          ),
        const AddPhotosLink(),
        Panel(
          children: [
            Heading('1. Get a key from ${company.name}', level: HeadingLevel.part),
            if (companies.length > 1)
              Menu(
                label: 'Company',
                heading: 'Company',
                picked: company.id.value,
                options: [for (final one in companies) MenuOption(value: one.id.value, label: one.name)],
                onPicked: _pickCompany,
              ),
            const _Hint(
              'What you type, what the box answers, photos picked for a page, and pictures of the TV, of the photos on the box and of the pages it hosts can be sent to this company. So can the last questions anyone asked, for the suggestions.',
            ),
            WebLink('What it keeps', onTap: () => _open(company.dataPage)),
            const _Hint(
              "The box keeps what is said in the chat for 90 days, so its owner can look back at it. Pictures aren't kept. The suggestions everyone sees are made from what was asked.",
            ),
            const _Hint(
              'The company charges your account there for use: from under a cent to about 20 cents a request, by model. Anyone on your Wi-Fi can ask.',
            ),
            WebLink("Open ${company.name}'s page for keys", onTap: () => _open(company.keysPage)),
            _Hint('${company.limitHint} The key should have a limit of its own there, so it can never cost more than that.'.trimLeft()),
            const Heading('2. Put it in', level: HeadingLevel.part),
            PlainField(label: 'The key', kind: FieldKind.secret, longest: 500, controller: _key, onSubmitted: _ignore),
            PlainField(label: 'PIN', kind: FieldKind.secret, longest: 12, controller: _pin, onSubmitted: _ignore),
            const _Hint('The PIN is in a file on the box, ~/video-scheduler/chat-pin. Setup made it.'),
            const _Hint(
              'Both are sent over your home Wi-Fi to the box, without the encryption websites use. Do this at home, not on a Wi-Fi you share with strangers.',
            ),
            FilledButton(onPressed: context.watch<AccessNotifier>().working ? null : lettingGo(_save), child: const Text('Set up the chat')),
            const _Hint('The model and the most to spend a day are set in the chat itself: ask it to change its settings.'),
          ],
        ),
        const NoticeLine(),
      ],
    );
  }

  Company get _company => widget.needs.companies.firstWhere((company) => company.id == _companyId, orElse: () => widget.needs.companies.first);

  void _ignore(String text) {}

  void _pickCompany(String id) => setState(() => _companyId = CompanyId(id));

  void _open(Uri address) => context.read<AccessNotifier>().open(address);

  void _save() => unawaited(context.read<AccessNotifier>().setUp(NewKey(company: _company.id, key: ApiKey(_key.text), pin: Pin(_pin.text))));
}

final class _Hint extends StatelessWidget {
  final String words;

  const _Hint(this.words);

  @override
  Widget build(BuildContext context) => Text(words, style: context.letters.bodySmall);
}
