import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../box/domain/phone_page.dart';
import 'conversation_notifier.dart';

final class CopyingArea extends StatefulWidget {
  final Widget child;

  const CopyingArea({super.key, required this.child});

  @override
  State<CopyingArea> createState() => _CopyingAreaState();
}

final class _CopyingAreaState extends State<CopyingArea> {
  static const _shown = Duration(seconds: 2);

  String _selected = '';

  @override
  Widget build(BuildContext context) => CallbackShortcuts(
    bindings: {const SingleActivator(LogicalKeyboardKey.keyC, control: true): _copy, const SingleActivator(LogicalKeyboardKey.keyC, meta: true): _copy},
    child: SelectionArea(onSelectionChanged: _changed, contextMenuBuilder: _menu, child: widget.child),
  );

  Widget _menu(BuildContext context, SelectableRegionState region) => AdaptiveTextSelectionToolbar.buttonItems(
    anchors: region.contextMenuAnchors,
    buttonItems: [
      ContextMenuButtonItem(
        label: 'Copy',
        onPressed: () {
          _copy();
          region.hideToolbar();
        },
      ),
      ContextMenuButtonItem(label: 'Select all', onPressed: () => region.selectAll(SelectionChangedCause.toolbar)),
    ],
  );

  void _changed(SelectedContent? selection) {
    if (selection?.plainText case final String words when words.isNotEmpty) _selected = words;
  }

  void _copy() {
    if (_selected.isEmpty) return;
    final words = switch (context.read<ConversationNotifier>().copy(_selected)) {
      Copying.copied => 'Copied',
      Copying.refused => "It couldn't be copied",
    };
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(duration: _shown, content: Text(words)));
  }
}
