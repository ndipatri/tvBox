import '../../box/domain/surface_message.dart';
import 'open_form.dart';
import 'photos.dart';

sealed class FormsEvent {}

final class FormGone implements FormsEvent {
  const FormGone();
}

final class FormChanged implements FormsEvent {
  final OpenForm form;

  const FormChanged(this.form);
}

final class LookAtPart implements FormsEvent {
  final PartId part;

  const LookAtPart(this.part);
}

final class TvFaces implements FormsEvent {
  final Shape way;

  const TvFaces(this.way);
}
