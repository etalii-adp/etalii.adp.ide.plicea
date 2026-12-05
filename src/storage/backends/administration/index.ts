/* The administration backend: what the administration portal of the showcase starts with (spec 101, FR-050). A world
   in this page that starts from the example data folder and keeps nothing: the administrator is signed in, and every
   call of the portal is answered from the example. */
import { administration as seed } from '../_example/admin';
import { InPage } from '../common/in-page';
import { makeWorld } from '../common/server';

export const administration = (): InPage => new InPage('administration', makeWorld(seed));
