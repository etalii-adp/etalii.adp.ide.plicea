/* A .proto text (https://protobuf.dev/reference/protobuf/proto3-spec/) read into the description of a file protobuf
   itself has, FileDescriptorProto, from which a message is written and read (methods.ts): its messages, enums and
   services, with the names of their types found in the scopes they stand in. It reads proto3 and proto2. What does not
   change how a message is written, as the options and the comments, is passed over; of what is imported it knows
   protobuf's own files alone (google/protobuf/), since a request holds one text. */
import type { FileDescriptorProto } from '@bufbuild/protobuf/wkt';
import { Reader } from './proto-reader';
import { tokensOf } from './proto-words';

/** Reads a .proto text; known are the files it may import, by their paths. Throws, in words with the line, what keeps it
    from being read. */
export const readProto = (source: string, known: ReadonlyMap<string, FileDescriptorProto>): FileDescriptorProto =>
  new Reader(tokensOf(source)).read(known);
