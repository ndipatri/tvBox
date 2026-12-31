import 'dart:async';

import 'package:material_ui/material_ui.dart';

final class Viewed extends StatefulWidget {
  final Widget child;

  const Viewed({super.key, required this.child});

  static ViewedArea of(BuildContext context) =>
      context.getInheritedWidgetOfExactType<_ViewedScope>()?.area ?? (throw StateError('There is no Viewed above this.'));

  @override
  State<Viewed> createState() => _ViewedState();
}

final class ViewedArea extends ChangeNotifier {
  final GlobalKey _key = GlobalKey();

  bool sees(RenderBox box) {
    final area = _key.currentContext?.findRenderObject();
    if (area is! RenderBox || !area.hasSize || !box.attached || !box.hasSize) return false;
    final at = box.localToGlobal(Offset.zero, ancestor: area) & box.size;
    return at.overlaps(Offset.zero & area.size);
  }

  bool _moved(Notification notification) {
    if (notification is ScrollNotification || notification is ScrollMetricsNotification) notifyListeners();
    return false;
  }
}

final class _ViewedScope extends InheritedWidget {
  final ViewedArea area;

  const _ViewedScope({required this.area, required super.child});

  @override
  bool updateShouldNotify(_ViewedScope old) => false;
}

final class _ViewedState extends State<Viewed> {
  final ViewedArea _area = ViewedArea();

  @override
  void dispose() {
    _area.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _ViewedScope(
    area: _area,
    child: NotificationListener<Notification>(
      onNotification: _area._moved,
      child: KeyedSubtree(key: _area._key, child: widget.child),
    ),
  );
}

final class InView extends StatefulWidget {
  final Widget child;
  final void Function() onCame;
  final void Function() onWent;

  const InView({super.key, required this.child, required this.onCame, required this.onWent});

  @override
  State<InView> createState() => _InViewState();
}

final class _InViewState extends State<InView> {
  late final ViewedArea _area = Viewed.of(context);
  bool _seen = false;

  @override
  void initState() {
    super.initState();
    _area.addListener(_look);
    unawaited(_lookOnceDrawn());
  }

  @override
  void dispose() {
    _area.removeListener(_look);
    if (_seen) widget.onWent();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;

  Future<void> _lookOnceDrawn() async {
    await WidgetsBinding.instance.endOfFrame;
    _look();
  }

  void _look() {
    if (!mounted) return;
    final sees = switch (context.findRenderObject()) {
      final RenderBox box => _area.sees(box),
      _ => false,
    };
    if (sees == _seen) return;
    _seen = sees;
    sees ? widget.onCame() : widget.onWent();
  }
}
