\version "2.26.0"
% Ten instruments over many systems; the score runs to more than twenty pages
\paper { system-count = #60 }
\include "ten-instruments.ily"
\score {
  \new StaffGroup <<
    \new Staff \with { instrumentName = "Flauto" } \partA
    \new Staff \with { instrumentName = "Oboe" } \partB
    \new Staff \with { instrumentName = "Clarinetto in B" } \partC
    \new Staff \with { instrumentName = "Fagotto" } \partD
    \new Staff \with { instrumentName = "Corno in F" } \partE
    \new Staff \with { instrumentName = "Tromba" } \partF
    \new Staff \with { instrumentName = "Violino I" } \partG
    \new Staff \with { instrumentName = "Violino II" } \partH
    \new Staff \with { instrumentName = "Viola" } \partI
    \new Staff \with { instrumentName = "Violoncello" } \partJ
  >>
}
