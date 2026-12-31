extension type const AppVersion(String value) {}

enum Copying { copied, refused }

abstract interface class PhonePage {
  AppVersion get version;
  Stream<void> get returns;
  Copying copy(String words);
  void loadAgain();
  void open(Uri address);
}
