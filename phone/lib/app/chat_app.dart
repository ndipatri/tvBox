import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../access/domain/access_event.dart';
import '../access/ui/access_notifier.dart';
import '../access/ui/pin_screen.dart';
import '../access/ui/set_up_screen.dart';
import '../conversation/ui/talk_screen.dart';
import '../notices/ui/notice_line.dart';
import 'app_dependencies.dart';
import 'look.dart';

final class ChatApp extends StatelessWidget {
  final AppDependencies dependencies;
  final String title;

  const ChatApp({super.key, required this.dependencies, required this.title});

  @override
  Widget build(BuildContext context) => MultiProvider(
    providers: [
      ChangeNotifierProvider.value(value: dependencies.notices),
      ChangeNotifierProvider.value(value: dependencies.access),
      ChangeNotifierProvider.value(value: dependencies.pictures),
      ChangeNotifierProvider.value(value: dependencies.forms),
      ChangeNotifierProvider.value(value: dependencies.conversation),
    ],
    child: MaterialApp(
      title: title,
      debugShowCheckedModeBanner: false,
      theme: look(),
      home: const Scaffold(body: SafeArea(child: _PlaceShown())),
    ),
  );
}

final class _PlaceShown extends StatelessWidget {
  const _PlaceShown();

  @override
  Widget build(BuildContext context) => switch (context.select((AccessNotifier access) => access.place)) {
    Opening() => const Padding(padding: EdgeInsets.all(16), child: NoticeLine()),
    FirstSetUp(:final companies) => SetUpScreen.first(companies),
    ChangingSettings(:final companies, :final settings) => SetUpScreen(
      key: const ValueKey(SetUpKind.change),
      kind: SetUpKind.change,
      companies: companies,
      settings: settings,
    ),
    AskingPin() => const PinScreen(),
    Inside() => const TalkScreen(),
  };
}
