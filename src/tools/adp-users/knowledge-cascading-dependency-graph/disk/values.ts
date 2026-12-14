/* The values a cascading dependency graph's file holds, which the form on disk, the tool and the agent share. */

/* the routes a dependency's line may take, the ones Scribbles draws a connection line along (its client's public face
   draws them; a unit test holds the two lists together); straight is the one a line that says none takes */
export const ROUTES = ['straight', 'curve', 'angled', 'rounded'] as const;
export const STRAIGHT = 'straight';
/* the knockout threshold of an element whose line says none, and of a new one: it holds while more than a quarter of
   its inputs are healthy */
export const KNOCKOUT = 25;
/* the bounds of a threshold, in percent */
export const LEAST = 0;
export const MOST = 100;
/* An id of an element or a dependency: letters, digits, _ and -, at most 60 of them. One the tool makes is ten
   characters of 0-9a-z, at random. */
export const ID = /^[A-Za-z0-9_-]{1,60}$/;
