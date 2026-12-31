import 'package:flutter/semantics.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SemanticsBinding.instance.ensureSemantics();
  runApp(
    MaterialApp(
      theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xffff8a1f), brightness: Brightness.dark)),
      home: const Scaffold(body: Text('Nothing here yet')),
    ),
  );
}
