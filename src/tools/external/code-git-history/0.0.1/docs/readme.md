# Git History

Shows the history of a Git repository as a living picture: its folders and files as a graph, and the people who worked on it flying to the files they add, change and delete, from the first commit until now. It is inspired by [Gource](https://gource.io), but it is a view you work with in Plicea rather than a film.

![The history of a Git repository, with contributors at the files they changed](code-git-history.png)

## Adding it to a repository

Right-click a Git repository in the Explorer, choose **Add Tool** and then **Git History**. A repository is the project itself, or a link to another repository; which one it is, and what is in it, does not matter. The view **History** then stands among the views at the top right of the document panel. **Remove Tool** takes it away again. Only the name of the tool is kept, in the `.adp` of the item; the repository itself is never changed.

## What you see

- Each folder is a point with a line to the folder it is in, and its files are packed around it, the largest in the middle.
- A file is as large as it is: the more bytes it has, the larger its disc. Its colour is that of its type, or of the contributor who changed it last; you choose which at the top of the legend, at the top left.
- A contributor is a disc with their first letters, in a colour that is always theirs. A beam goes from them to each file of a commit: green where they add it, yellow where they change it, red where they delete it. The file then glows in the colour of the contributor for a while.
- Nobody places the folders and files: the picture arranges itself, and only what you look at is yours to change.

The legend names the types with the most files, or the contributors who were the last to change the most files, with how many files that is. Point at a row of it to make its files stand out. With **Last changed by** the colours of the files are those of the contributors that fly around, at every moment of the history; in a large repository it takes a while until this is known of every file, and the legend counts down how many are left.

Click a contributor, a file or a folder to read more about it in the Properties. Double-click a file to open it, where it is part of the project.

## Playing the history

The view opens with the repository as it is now. **Play** starts from the first commit, and **Pause** holds the picture where it is. The timeline shows how busy each period was; drag it to go to another day. **Speed** says how much time passes in a second, from a minute to a year; at less than a day per second the time is shown beside the day. A longer period in which nothing happened is shortened to about a second.

## Looking at it

| View | Shows |
| --- | --- |
| Fit All | The whole repository, however it grows |
| Track Changes | Everyone who is at work, and the files they change |
| Fit Latest Changes | The files of the last commit |
| Follow Contributor | The contributor you selected, or else the busiest one |
| Manual | What you pan and zoom to yourself |

Panning or zooming starts **Manual** by itself; any other button takes the picture back. The mouse does what it does on every canvas (Settings > Canvas).

| Key | Does |
| --- | --- |
| Space | Play or Pause |
| Left, Right | Earlier or later on the timeline, with Shift further |
| Home, End | The first commit, and now |
| +, - | Zoom in and out |

## With others

The guests of a collaboration on the item the tool was added to see its Git History too, and play, pan and zoom it for themselves. They look at it only: your repository is not sent to them.

## With the agent

The agent can sum up the history of a repository the tool was added to: who worked on it, who was the last to change how many files, which files changed most, which are the largest, and the latest commits, over all of it or for a period, a folder or a contributor.

## Good to know

- Merge commits are left out: what they bring together is shown as the commits themselves.
- The sizes of files need the files of old commits. In a clone that was made without them, files are shown small.
- A history that was cut short when it was cloned begins at the first commit that is there.
- How you look at a history is kept in your browser, for each repository, and is not shared with others.
