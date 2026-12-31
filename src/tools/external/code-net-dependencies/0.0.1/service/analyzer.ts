/* The reader of C# (reader.ts), as the C# program it is: it reads the source with Roslyn and writes what it found as the
   JSON of an Analysis (library-dependencies, analysis.ts). It is compiled by the .NET SDK of the person who uses it.
   It follows the methods that put a program together, from its first or from those that take a collection of services:
   those of Microsoft's container and Autofac, and classes that are made by hand; an if, a switch or a choice between
   two values is a switch of the program only where it compares one expression with values it names. */
import { ANSWER } from './program/answer';
import { CALLS } from './program/invocations';
import { CONDITIONS } from './program/conditions';
import { CONTAINERS } from './program/containers';
import { REGISTRATIONS } from './program/registrations';
import { SOURCES } from './program/sources';
import { SWITCHES } from './program/switches';
import { TYPES } from './program/types';
import { WALKING } from './program/walking';

export const ANALYZER = ANSWER + SOURCES + WALKING + CONDITIONS + SWITCHES + CALLS + REGISTRATIONS + CONTAINERS + TYPES;
