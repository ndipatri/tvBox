import 'package:material_ui/material_ui.dart';

const double widest = 480;

const _accent = Color(0xffff8a1f);
const _words = Color(0xfff2f2f2);
const _dim = Color(0xffa0a0a0);
const _card = Color(0xff1e1e1e);
const _inner = Color(0xff262626);
const _field = Color(0xff2c2c2c);
const _line = Color(0xff3a3a3a);
const _ground = Color(0xff121212);
const _mine = Color(0xff4a3113);

extension Looking on BuildContext {
  ColorScheme get colors => Theme.of(this).colorScheme;
  TextTheme get letters => Theme.of(this).textTheme;
}

ThemeData look() {
  const colors = ColorScheme.dark(
    primary: _accent,
    onPrimary: Color(0xff1a1a1a),
    primaryContainer: _mine,
    onPrimaryContainer: _words,
    secondary: _accent,
    surface: _ground,
    onSurface: _words,
    onSurfaceVariant: _dim,
    surfaceContainerLow: _inner,
    surfaceContainer: _card,
    surfaceContainerHigh: _card,
    surfaceContainerHighest: _field,
    outline: _line,
    outlineVariant: _line,
    error: Color(0xffff6b6b),
  );
  const button = TextStyle(fontFamily: 'Roboto', fontSize: 18, fontWeight: FontWeight.w600);
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(12));
  const padding = EdgeInsets.symmetric(horizontal: 16, vertical: 12);
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(10),
    borderSide: const BorderSide(color: _line),
  );
  return ThemeData(
    colorScheme: colors,
    fontFamily: 'Roboto',
    scaffoldBackgroundColor: _ground,
    textTheme: const TextTheme(
      headlineSmall: TextStyle(fontSize: 26, fontWeight: FontWeight.w700, height: 1.3),
      titleMedium: TextStyle(fontSize: 19, fontWeight: FontWeight.w700, height: 1.4),
      titleSmall: TextStyle(fontSize: 15, color: _dim, height: 1.4),
      bodyLarge: TextStyle(fontSize: 18, height: 1.4),
      bodyMedium: TextStyle(fontSize: 18, height: 1.4),
      bodySmall: TextStyle(fontSize: 14, color: _dim, height: 1.4),
      labelLarge: button,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(48, 52), padding: padding, shape: shape, textStyle: button),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 48),
        padding: padding,
        shape: shape,
        textStyle: button,
        foregroundColor: _words,
        backgroundColor: _field,
        side: const BorderSide(color: _line),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 48),
        foregroundColor: _dim,
        textStyle: const TextStyle(fontFamily: 'Roboto', fontSize: 15),
      ),
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: _field,
      border: border,
      enabledBorder: border,
      labelStyle: const TextStyle(color: _dim),
      errorMaxLines: 5,
      helperMaxLines: 5,
      hintMaxLines: 3,
    ),
    cardTheme: CardThemeData(
      color: _inner,
      margin: EdgeInsets.zero,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: _line),
      ),
    ),
  );
}
