import 'dart:math';

import '../../box/domain/json.dart';

final class SliderScale {
  static const _stepsUncounted = 10;

  final num least;
  final num most;
  final int steps;

  const SliderScale({required this.least, required this.most, required this.steps});

  factory SliderScale.fromMap(Json map) => SliderScale(least: map.number('min'), most: map.number('max'), steps: map.number('steps').toInt());

  num nearest(num value) => switch (value) {
    _ when value <= least => least,
    _ when value >= most => most,
    _ => num.parse(value.toStringAsFixed(_decimals)),
  };

  String inWords(num value) => switch (nearest(value)) {
    final num near when near == near.roundToDouble() => '${near.toInt()}',
    final near => '$near',
  };

  int get _decimals {
    final step = (most - least) / (steps > 0 ? steps : _stepsUncounted);
    return step > 0 ? (2 - (log(step) / ln10).floor()).clamp(2, 12) : 2;
  }
}
