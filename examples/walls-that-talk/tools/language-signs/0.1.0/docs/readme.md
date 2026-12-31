# Sign by Sign

Reads old writing in a picture, sign by sign, and writes new sentences with the same signs. What it knows of a writing (its signs, its words and its rules) is in the document, so the same tool serves hieroglyphs, runes, wedges or an alphabet that you make up.

## The diagram

A text is a picture that is read or a sentence that is written. The picture stands at the top, or at the left where the lines go down, with a box around each sign. From every box a line goes to the sign it is, from the signs to the words they make and from the words to what they mean together. The numbers say in which order the signs are read.

- **Add Picture** takes one or more pictures from your computer (PNG, JPEG, WebP or GIF), and so does dropping them on the page. Each is copied into the folder of the document and becomes a text of its own. A text without a picture, as **Picture to read** in the Toolbox makes, asks for one, and also offers the pictures the project has already.
- **Find Signs** boxes the signs in a clear drawing and says what each of them looks like. In a photo of worn stone, take **Box** from the Toolbox and draw a box around a sign yourself.
- Pick a sign and choose which one it is. A dashed box is a guess, a green one is what a person said. Everything a person confirms is an example of how that sign can look, so the next picture is guessed better.
- A sign that is not in the set yet is added from the picture itself: its outline is traced.
- A **new sentence** is made of words, of names that are spelled by their sounds, and of single signs. A rule about the order says so when the words stand in another one.

## The designer

- **Signs**: what each sign is called, what it says, whether it is said at all, and what it says in a foreign name. The number on a sign is how many times a person found it in a picture.
- **Words**: the signs of a word, what it says, what it means, what kind of word it is, and where that is from.
- **Rules**: each can be switched off to see what it does. An order rule names the kinds of words as they are written, says which of them is read first, and what they mean together: `{3}, {2} {1}`.

| Kind of rule | What it does |
| --- | --- |
| Order | Words of these kinds, written in this order, belong together and mean this |
| Echo | A sign that repeats the end of the sign before it is not said twice |
| Silent | Signs that only show what kind of word it is are not said |
| Divider | A sign that stands between two words ends a word |
| Foreign names | In a name that is spelled out, a sign says its other sound |
| Filled up | A consonant without a vowel of its own borrows the one after it |
| Stand-in | A sound that the writing has no sign for is written with another |

## The agent

It can read a text, compare a sign with the set, add and change signs, words and rules, name a box, write a sentence and put words in the order of a rule. What it says of a sign stays a guess until a person confirms it.

## The file

A writing system is a `.signs` file in YAML, with its pictures beside it. The outline of a sign is the path of an SVG drawing, 200 units to a line of writing. A box is `[x, y, width, height]` in the pixels of its picture.
