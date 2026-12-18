\version "2.26.0"
% A piano's grand staff, with an upbeat, voices on one staff and a change of staff
\score {
  \new PianoStaff \with { instrumentName = "Piano" } <<
    \new Staff = "up" \relative c'' {
      \key c \minor \time 3/4 \partial 4 g4 |
      << { c4 d es } \\ { g,2 f4 } >> | g'2. |
      es4 d c | c2 r4 \bar "|."
    }
    \new Staff = "down" \relative c {
      \clef bass \key c \minor \time 3/4 \partial 4 r4 |
      c4 <es g> q | b <d g> q |
      c \change Staff = "up" <es' g> \change Staff = "down" <f, as> | <c' es>2 r4
    }
  >>
}
