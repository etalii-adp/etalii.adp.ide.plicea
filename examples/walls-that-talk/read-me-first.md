# Walls that talk

A temple wall in the south of Egypt has said one name for more than 3,200 years. For most of that time nobody could read it. This is the project of the video in which two people make a tool that can help: you box the signs in a photo, say what each of them is, and it reads them by the rules you keep. Then you write a sentence of your own with the same signs.

## How it is composed

- **Research**: the mind map "What the tool has to do" was made before a line of code was written. "Who cracked what" is a table of the people who read these writings first, with the address of the source in its last column, and of two writings that nobody can read yet. "A long silence" puts the discoveries on a timeline.
- **Our own tools**: "Sign by Sign" is a tool in the Tool builder. Its page says what the tool is, and its code is in the folder `language-signs` beside it, with its tests.
- **Writings**: four writing systems, each in a `.signs` file with its signs, words, rules and texts, and the pictures they are read from. They are plain files until you load the tool. The Explorer shows them when you right-click "Writings" and choose **View As**, **File System**.

## What to try

1. Open "Sign by Sign", press **Trust Project** and then **Load**. Show "Writings" as File System, right-click `egyptian.signs` and choose **Add as Sign by Sign**.
2. In **Diagram**, choose "The wall at Abu Simbel" and follow the lines from the stone to its meaning. The numbers say in which order the signs are read.
3. Pick a sign in the picture. Beside it stands which signs it looks like, and how much. Every sign a person confirms is an example for the next picture.
4. In **Designer**, open **Rules** and switch "The god is written first" off. Go back to the wall and see what is left of the sentence.
5. Make a new sentence in **Diagram** and type your own name. Put the words in the wrong order and see which rule notices.
6. Read a picture of your own: press **Add Picture** above the diagram, or drop the file on the page. **Find the Signs** boxes them in a clear drawing; in a photo, take **Box a Sign** from the Toolbox.
7. Add the other three as well. The same tool reads runes, wedges and the lists of a Greek palace, because what it knows of a writing is in the file and not in the code.

## What is certain, and what is not

- The Egyptian signs have the codes and sounds of Gardiner's sign list. Egyptian writes no vowels: what stands here as "imn" we call Amun, by way of later Greek and Coptic. Books on the kings write the name on the wall as Ramesses, "Ra is the one who bore him", with "beloved of Amun".
- "Mila is good" is a sentence of our own, after the rule that what somebody is comes first. No Egyptian wrote it.
- The names on the golden horn are certain, but what they mean is not. "Holtijaz" may be "of Holt" or "son of Holt".
- Old Persian is read as in Kent's Old Persian, Linear B as in Ventris and Chadwick's Documents in Mycenaean Greek. The signs for l and r are one in Linear B, so "Mila" becomes "mi-ra".
- The tool does not read a wall by itself. It finds signs in clear drawings, and it compares outlines. In a photo of worn stone a person draws the boxes, and it is always a person who decides.

## Where the pictures are from

- `ptolemy.png`: a drawing of the ring of Ptolemy V by the makers of JSesh, in the public domain (CC0).
- `cleopatra.jpg`: from I. Rosellini, I monumenti dell'Egitto e della Nubia (1832 to 1844), New York Public Library, in the public domain.
- `ramesses.jpg`: a photo from Pexels (32719422), under the Pexels license.
- `xerxes.png`: the inscription of Xerxes at Persepolis as C. Niebuhr copied it, published in 1778, in the public domain.
- `horn.jpg` and `builders.jpg`: our own drawings after the inscription DR 12 and the first line of tablet PY An 35. They are not pictures of the objects.
- The outlines of the signs are from the Noto fonts for Egyptian hieroglyphs, runes, Old Persian and Linear B, under the SIL Open Font License 1.1.

## What it needs

Loading the tool and running its tests needs Plicea on a computer of your own, and a project you trust, since a tool runs with your rights. The online version shows the page of the tool, its code, the research and the `.signs` files as text.

## How it was made

The code of the tool was written with Claude for the video. Sam and Mila are made up.
