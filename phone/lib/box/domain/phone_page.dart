extension type const AppVersion(String value) {}

extension type const PageName(String value) {}

enum Copying { copied, refused }

abstract interface class PhonePage {
  AppVersion get version;
  Stream<void> get returns;
  PageName get askedFirst;
  Stream<PageName> get asked;
  Copying copy(String words);
  void loadAgain();
  void open(Uri address);
}
