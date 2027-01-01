extension type const PictureShape(double value) {
  static const _unseen = 0.01;

  bool fits(double room) => room > 0 && (value / room - 1).abs() < _unseen;
}
