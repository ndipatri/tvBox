// The one tool the chat's AI has that other agents don't: a form in the
// conversation, for the person to fill in. What a form may be is in form.js.
'use strict';
const { PARTS, MOST_PARTS } = require('./form.js');

// What the AI is told of each part. The test for this list finds one left out.
const SAYS = {
  Column: '{ children: [ids] }, one under the other',
  Row: '{ children: [ids] }, side by side, for two or three short ones',
  Card: '{ child: id }, a box around a group',
  Divider: '{}, a line',
  Text: '{ text, variant: body or caption }',
  Image: '{ url, description }, a picture on a page this box hosts, as <page>/<file>, such as mochi-cafe/photos/decaf-1.jpg. No other pictures',
  TextField: '{ label, path, variant: shortText, longText or number, placeholder, checks }. A number one gives a number, or "" when empty',
  CheckBox: '{ label, path }',
  ChoicePicker: '{ label, path, options: [{ label, value }], variant: mutuallyExclusive or multipleSelection, checks }. It gives a list of values',
  Slider: '{ label, path, min, max, steps: how many steps from min to max }. data must have its number, so use a number TextField for one that may be empty',
  DateTimeInput: '{ label, path, checks }, a time of day, picked on the phone\'s clock. It holds and gives HH:MM, 24-hour, or "" when none was picked. required is its only check',
  DayPicker: '{ label, path, checks }, a day that comes every year, picked by month and day. It holds and gives MM-DD, or "" when none was picked. required is its only check. A day such as 11-4thu needs a TextField',
  PhotoPicker: '{ label, path, checks }, a photo from the phone. It starts empty, and gives a name for put_picture, or "" when none was picked. Put an Image of the present one beside it',
  FilePicker: '{ label, path, checks }, photos and videos from the phone to play on the TV, several at once. It starts empty, and gives a list of names for add_uploads',
  MediaPicker: '{ label, path, playlist, only: uploads, checks }, every photo and video on the box, or only those people added, as small pictures to tick. The box fills it in: with a playlist, what it plays starts ticked, and you get back which were newly ticked and which no longer are. Without one none is ticked, and you get the names of those ticked. One in a form',
  Button: '{ child: the id of a Text, event: { name, sends: [paths] }, variant: default, primary or borderless }. Without sends it sends every field',
};

const SHOW_FORM = {
  name: 'show_form',
  description: 'Shows the person a form in the chat, for several details at once, or for photos and videos from their phone. You get back what they filled in, once they tap a button, or that they closed it. ' +
    'Make or change nothing for it before it is filled in, not even an empty page: they may close it, and then nothing should be different. ' +
    'Ask for this last in an answer: nothing asked for after it is done. A tap on its button is not a Yes: the page still asks before anything is deleted or replaced. ' +
    'The page adds Not now by itself. Never ask for a password, a key or a PIN. ' +
    'components is a list of at most ' + MOST_PARTS + ' parts, each { id, component, ... }. One has the id root, usually a Column, and every other part is in exactly one other. The parts: ' +
    PARTS.map((name) => name + ' ' + SAYS[name]).join('. ') + '. ' +
    'path is where a field\'s value is in data, such as /decaf/name; give each field its own. ' +
    'checks is a list of { call: required }, { call: numeric, min, max } or { call: length, min, max }, each with a message if you like.',
  inputSchema: {
    type: 'object',
    properties: {
      components: {
        type: 'array',
        description: 'The parts, in any order.',
        items: {
          type: 'object',
          properties: { id: { type: 'string', description: 'Letters, digits and _.' }, component: { type: 'string', enum: PARTS } },
          required: ['id', 'component'],
        },
      },
      data: { type: 'object', description: 'What the fields hold at first, by path: { "decaf": { "name": "Hologram" } }. Leave out what is empty.' },
    },
    required: ['components'],
  },
};

module.exports = { SHOW_FORM, SAYS };
