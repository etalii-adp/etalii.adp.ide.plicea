\version "2.26.0"
% Dynamics, hairpins, slurs, ties, articulations, ornaments, a fermata, tuplets, grace notes and a rest of whole bars
\score {
  \new Staff \relative c'' {
    \time 4/4 \tempo "Allegro" 4 = 120
    c4\p\< d( e) f\! | g2~ g8 a-. b-> c-- |
    \tuplet 3/2 { d8 c b } a4\trill \grace { b16 } a4 g\fermata |
    R1*3 | \acciaccatura d8 c2\ff r \bar "|."
  }
}
