# .NET Sonar analysis

An Analysis view for .NET code: it has SonarQube on your own computer read a .NET solution or project, runs its tests with their code coverage beside it, and shows what was found as one report that you filter, search and work through.

It is a tool you add to the items you want to analyze: choose Add Tool > .NET Sonar analysis in the context menu of a .NET solution or a .NET project, and the item shows Analysis beside its other views. Remove Tool takes it away again. Each item keeps the tools added to it in its `.adp`, under `tools`.

![The overview of the analysis of a .NET solution: the files as a heat map, what to do first, and the findings by severity, quality and rule](code-dotnet-analysis-sonar.png)

## What you can do

- Run the analysis with the small Run button at the right of the breadcrumbs, from Run Analysis in the context menu, or from the run widget of the title bar. It builds the code, runs the tests, sends what it finds to your SonarQube and shows the report, usually in less than a minute for a small solution. Stop ends it.
- Choose beside the button whether the tests and their code coverage are taken in. What you choose is remembered for the item.
- See on the Overview how the code is doing at a glance: the quality gate, a heat map in which every file is a block, a pie of the severities, the qualities with their ratings, the rules most often broken, and how it went over the analyses.
- Begin with What to do first: the tests that fail, then the worst findings that take the least time, then the files with the most lines no test runs. A click leads to the place.
- Narrow the Findings by severity, quality, rule, tag, or to those that are new since the last analysis, and search them with the field at the right, which works on every page. The one you choose shows its code, why it matters and how it is fixed. Open the code goes to the line, and Copy gives you the finding, or the whole list, as text for an agent or a colleague.
- Color the heat map of the Files by findings, time to fix, complexity, duplicated lines or what is not covered, and click a folder to go into it.
- See the Tests as blocks within their classes, colored by result or by duration, with the message and the stack trace of one that fails.
- See the Coverage as a heat map, and for each file the lines no test runs, each of which opens in the code.

What SonarQube finds that is a blocker or high, the tests that fail and the errors of a build that fails are in the Problems too.

## Setting it up

The first time, the view lists what an analysis needs, with what puts each right:

1. The .NET SDK.
2. The SonarScanner for .NET, which the Install button installs for you.
3. SonarQube. With Docker, `docker run -d --name sonarqube -p 9000:9000 sonarqube:community` starts one on your computer.
4. A user token of SonarQube (My Account > Security), pasted in the settings.

Settings > Tools > .NET Sonar analysis has the address of the server and the token, where the scanner is, whether the tests and the coverage are taken in, which files are left out, and which findings are in the Problems. The address, the token and the scanner are yours or the host instance's alone, never a project's, and the token is kept as a secret. A server on another computer is reached by https only.

For the coverage, a project of tests needs the package `coverlet.collector`, which the xUnit template of .NET adds.

An analysis runs programs, so it needs Plicea on your own computer: the online version does not have it. The guests of a collaboration on the solution or project look at your last analysis, search and filter it, and see one that runs, but only you run or stop one.

## The agent

The agent can run the analysis of an item the tool was added to, read its summary, list the findings and the files that are covered least, and have a rule explained. Ask it for example to put the findings of one severity right, and to analyze again to see that they are gone.

## Where it got its ideas

The words for severities and qualities are SonarQube's own. The heat map is a treemap, laid out as Bruls, Huizing and van Wijk describe in "Squarified Treemaps" (2000), as code maps in tools like NDepend and CodeScene use it.
