\version "2.26.0"
% A repeat with two endings, a mark and a double bar
\score {
  \new Staff \relative c' {
    \repeat volta 2 { c4 d e f | g1 }
    \alternative { { a4 g f e | d1 } { b'4 c d e } }
    \mark \default c1 \bar "||" g1 \bar "|."
  }
}
