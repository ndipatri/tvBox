import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';
import 'package:web/web.dart' as web;

import 'app/app_dependencies.dart';
import 'app/chat_app.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SemanticsBinding.instance.ensureSemantics();
  final dependencies = AppDependencies.ofBrowser();
  runApp(ChatApp(dependencies: dependencies, title: web.document.title));
  dependencies.start();
}
