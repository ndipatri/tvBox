import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../access/ui/access_notifier.dart';
import 'web_link.dart';

final class AddPhotosLink extends StatelessWidget {
  static final Uri _easyPage = Uri(path: '/');

  const AddPhotosLink({super.key});

  @override
  Widget build(BuildContext context) => WebLink('Add photos', onTap: () => context.read<AccessNotifier>().open(_easyPage));
}
