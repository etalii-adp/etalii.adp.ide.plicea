\version "2.26.0"
% Each clef, a key of sharps and of flats, and the common time signatures
\score {
  \new Staff \relative c' {
    \clef treble \key g \major \time 4/4 g'4 a b c | d1 |
    \clef alto \key f \major \time 3/4 c,4 d e | f2. |
    \clef tenor \key d \minor \time 2/2 d2 e | f1 |
    \clef bass \key es \major \time 6/8 es,4. g8 f es | bes'2. |
    \clef "treble_8" \key a \major \time 2/4 a8 b cis d | e2 |
    \clef soprano \key c \major \time 3/8 c8 d e | f4. |
  }
}
