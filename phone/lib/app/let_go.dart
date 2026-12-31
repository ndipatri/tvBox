import 'package:flutter/widgets.dart';

VoidCallback lettingGo(VoidCallback does) => () {
  FocusManager.instance.primaryFocus?.unfocus();
  does();
};
