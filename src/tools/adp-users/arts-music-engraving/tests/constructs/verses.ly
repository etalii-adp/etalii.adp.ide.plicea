\version "2.26.0"
% A voice with two verses of lyrics, hyphens and an extender
melody = \relative c'' { \key f \major \time 3/4 c4 a f | g2 a4 | bes4( a) g | f2. \bar "|." }
\score {
  <<
    \new Staff \new Voice = "song" \melody
    \new Lyrics \lyricsto "song" { \set stanza = "1." Ma -- ny a sum -- mer __ day. }
    \new Lyrics \lyricsto "song" { \set stanza = "2." All the long win -- ter night. }
  >>
}
