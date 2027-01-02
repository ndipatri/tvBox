// The chat's own tools for forms in the conversation, for the person to fill
// in, which other agents don't have: one the AI makes itself, and three the box
// makes. What a form may be is in form.js, and the settings' in chat-settings.js.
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
    'The page adds Not now by itself. Never ask for a password or a key. ' +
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

const CHOOSE_VIDEO = {
  name: 'choose_video',
  description: 'Has the person choose one video, from those on the box, shown as pictures, or from their phone. Use it whenever a video is wanted and they didn\'t name one. You get back its name, or that they closed it. ' +
    'Ask for this last in an answer: nothing asked for after it is done. Change nothing for it before one is chosen.',
  inputSchema: {
    type: 'object',
    properties: { for: { type: 'string', description: 'What it is for, in a few words the person reads after "Choose a video for", such as: the page harbor.' } },
    required: ['for'],
  },
};
// The form for it, as show_form takes one.
const videoForm = (what) => ({
  components: [
    { id: 'root', component: 'Column', children: ['what', 'video', 'use'] },
    { id: 'what', component: 'Text', text: 'Choose a video for ' + what },
    { id: 'video', component: 'PicturePicker', label: 'Video', path: '/video', takes: 'videos', checks: [{ call: 'required', message: 'Choose a video first.' }] },
    { id: 'use', component: 'Button', child: 'use_words', event: { name: 'use' }, variant: 'primary' },
    { id: 'use_words', component: 'Text', text: 'Use this video' },
  ],
});

const EDIT_PAGE = {
  name: 'edit_page',
  description: 'Shows the person the form of a page this box hosts, filled in with all there is to change on it, its pictures and video too. Use it, and not show_form, to change a page that list_pages gives form_in_the_chat. ' +
    'The box saves it by itself when they tap Save, so this ends your answer, and nothing asked for after it is done. You are told with the next question what they changed.',
  inputSchema: {
    type: 'object',
    properties: { page: { type: 'string', description: 'The page, as list_pages gives it.' } },
    required: ['page'],
  },
};

const CHANGE_SETTINGS = {
  name: 'change_settings',
  description: 'Shows the person the form of this chat\'s own settings, filled in as they are: the AI model it uses, its key, the most to spend a day, and how many questions the suggestions are made from. Use it whenever they want any of these seen or changed, also when they said what it should be: they fill it in. ' +
    'With show: take_off, it is a form to take the chat off this box. ' +
    'The box saves it by itself, with a PIN they type there, so this ends your answer, and nothing asked for after it is done. You are told with the next question what they changed.',
  inputSchema: {
    type: 'object',
    properties: { show: { type: 'string', enum: ['settings', 'take_off'], description: 'settings unless given.' } },
  },
};

module.exports = { SHOW_FORM, CHOOSE_VIDEO, EDIT_PAGE, CHANGE_SETTINGS, SAYS, videoForm };
