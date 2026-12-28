/* The New Project wizard. It asks what is being built, from a console application up to a solution on a platform as a
   service, what it is built with, and what it needs beside its code. The answers bring recipes: sets of elements that
   belong together. The recipes a person keeps become the hierarchy of the new project, which is composed further in the
   IDE. In place of all that a project can be made as a copy of an example: then the wizard goes from its first step to
   its last. The wizard is a page of its own, between the projects and the IDE: Cancel and Escape go back to the
   projects, and a project that is made opens in the IDE. */
import { startStored } from '../portal/dialogs/away';
import { start } from './start';
import '../given/symbols';

startStored(start);
