import 'package:flutter/material.dart';

const kPink = Color(0xFFFF2D8F);
const kPurple = Color(0xFF7B4DFF);
const kInk = Color(0xFF1C1530);
const kMint = Color(0xFFD3F7E6);
const kGreen = Color(0xFF0E7A57);

ThemeData buildTheme() => ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: kPurple, primary: kPurple),
      scaffoldBackgroundColor: Colors.white,
      appBarTheme: const AppBarTheme(backgroundColor: Colors.white, foregroundColor: kInk, elevation: 0),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.white,
        indicatorColor: kPink,
        labelTextStyle: WidgetStateProperty.all(const TextStyle(fontSize: 12)),
      ),
    );
