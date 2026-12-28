\version "2.24.0"

\header {
  title = "Ode to Joy"
  composer = "Ludwig van Beethoven"
}

right = \relative c' {
  \clef treble
  \key d \major
  \time 4/4
  fis4 fis g a | a g fis e | d d e fis | fis4. e8 e2 |
  fis4 fis g a | a g fis e | d d e fis | e4. d8 d2 |
  e4 e fis d | e fis8 g fis4 d | e fis8 g fis4 e | d e a,2 |
  fis'4 fis g a | a g fis e | d d e fis | e4. d8 d2 \bar "|."
}

left = \relative c {
  \clef bass
  \key d \major
  \time 4/4
  <d a'>1 | <a e'>1 | <d a'>1 | <a e'>1 |
  <d a'>1 | <a e'>1 | <d a'>1 | a'2 d, |
  a'1 | a1 | a1 | b4 e, a2 |
  <d, a'>1 | <a e'>1 | <d a'>1 | a'2 d, \bar "|."
}

\score {
  \new PianoStaff <<
    \new Staff \right
    \new Staff \left
  >>
  \layout { }
  \midi { \tempo 4 = 112 }
}
