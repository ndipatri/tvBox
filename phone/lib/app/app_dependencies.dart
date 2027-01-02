import 'dart:async';

import '../access/domain/access_hub.dart';
import '../access/ui/access_notifier.dart';
import '../box/services/browser_box.dart';
import '../box/services/browser_clock.dart';
import '../box/services/browser_kept.dart';
import '../box/services/browser_page.dart';
import '../box/services/own_number.dart';
import '../conversation/domain/conversation_hub.dart';
import '../conversation/ui/conversation_notifier.dart';
import '../forms/domain/forms_hub.dart';
import '../forms/services/browser_photos.dart';
import '../forms/services/page_form_rules.dart';
import '../forms/ui/forms_notifier.dart';
import '../notices/domain/notices_hub.dart';
import '../notices/ui/notices_notifier.dart';
import '../pictures/domain/pictures_hub.dart';
import '../pictures/ui/pictures_notifier.dart';

final class AppDependencies {
  final NoticesNotifier notices;
  final AccessNotifier access;
  final ConversationNotifier conversation;
  final FormsNotifier forms;
  final PicturesNotifier pictures;
  final AccessHub _accessHub;
  final ConversationHub _conversationHub;
  final FormsHub _formsHub;
  final PicturesHub _picturesHub;

  const AppDependencies._({
    required this.notices,
    required this.access,
    required this.conversation,
    required this.forms,
    required this.pictures,
    required this._accessHub,
    required this._conversationHub,
    required this._formsHub,
    required this._picturesHub,
  });

  factory AppDependencies.ofBrowser() {
    const clock = BrowserClock();
    final kept = BrowserKept();
    final page = BrowserPage(clock);
    final number = OwnNumber(kept);
    final box = BrowserBox(number);
    final notices = NoticesHub();
    final access = AccessHub(box: box, kept: kept, page: page, notices: notices);
    final conversation = ConversationHub(box: box, kept: kept, clock: clock, page: page, access: access, notices: notices);
    final forms = FormsHub(
      box: box,
      kept: kept,
      clock: clock,
      photos: BrowserPhotos(number),
      rules: const PageFormRules(),
      notices: notices,
      conversation: conversation,
    );
    final pictures = PicturesHub(box: box, clock: clock, conversation: conversation);
    return AppDependencies._(
      notices: NoticesNotifier(notices),
      access: AccessNotifier(access),
      conversation: ConversationNotifier(conversation),
      forms: FormsNotifier(forms),
      pictures: PicturesNotifier(pictures),
      accessHub: access,
      conversationHub: conversation,
      formsHub: forms,
      picturesHub: pictures,
    );
  }

  void start() {
    _picturesHub.start();
    _formsHub.start();
    _conversationHub.start();
    unawaited(_accessHub.start());
  }
}
