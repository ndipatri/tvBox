import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../a2ui/drawn.dart';
import '../../a2ui/drawn_part.dart';
import '../../app/let_go.dart';
import '../../app/look.dart';
import '../../box/domain/box.dart';
import '../domain/open_form.dart';
import '../../box/domain/json.dart';
import 'fields/button_part.dart';
import 'fields/day_part.dart';
import 'fields/files_part.dart';
import 'fields/form_text_part.dart';
import 'fields/labelled.dart';
import 'fields/media_part.dart';
import 'fields/menu_part.dart';
import 'fields/mover_part.dart';
import 'fields/photo_part.dart';
import 'fields/picture_choice_part.dart';
import 'fields/picture_part.dart';
import 'fields/secret_part.dart';
import 'fields/time_part.dart';
import 'forms_notifier.dart';

final class FormCard extends StatelessWidget {
  final OpenForm form;

  const FormCard({super.key, required this.form});

  @override
  Widget build(BuildContext context) {
    final forms = context.read<FormsNotifier>();
    return DecoratedBox(
      decoration: BoxDecoration(
        color: context.colors.surfaceContainer,
        border: Border.all(color: context.colors.primary, width: 2),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 14,
          children: [
            Drawn(
              key: ValueKey(form.id),
              message: form.message,
              values: form.values,
              wrong: form.wrong,
              off: form.canBeSent ? const {} : {for (final button in form.message.kind('Button')) button.id},
              looks: forms.looks,
              parts: {
                'Button': _button,
                'TextField': FormTextPart.new,
                'SecretField': SecretPart.new,
                'ChoicePicker': MenuPart.new,
                'Slider': MoverPart.new,
                'DateTimeInput': (part) => TimePart(part, form: form.id),
                'DayPicker': (part) => DayPart(part, months: forms.months),
                'PhotoPicker': PhotoPart.new,
                'FilePicker': FilesPart.new,
                'MediaPicker': MediaPart.new,
                'PicturePicker': (part) => PictureChoicePart(part, now: _pathOf(part)),
                'Image': (part) => PicturePart(part, path: _pathOf(part)),
              },
              broken: "This form can't be shown. Tap Not now, and ask in words.",
              gap: 14,
              onChanged: forms.change,
              onTap: (button) => unawaited(forms.tap(button)),
            ),
            WrongWords(form.said),
            OutlinedButton(onPressed: form.canBeClosed ? lettingGo(() => unawaited(forms.notNow())) : null, child: const Text('Not now')),
            Text(
              form.hasSecrets
                  ? "What you fill in goes only to the box, over your home Wi-Fi without the encryption websites use. The AI isn't given the key or the PIN."
                  : "Don't put a password, a key or the PIN in here: what you fill in goes to the AI.",
              style: context.letters.bodySmall,
            ),
          ],
        ),
      ),
    );
  }

  Widget _button(DrawnPart part) => ButtonPart(part, words: form.message.parts.firstWhere((one) => one.id == part.part.child).value.text('text'));

  BoxPath _pathOf(DrawnPart part) =>
      BoxPath('/api/chat/form/picture/${form.message.withPictures.indexWhere((one) => one.id == part.id)}?form=${form.id.value}');
}
