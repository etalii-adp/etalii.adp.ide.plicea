%% What LilyPond 2.26 placed where, written as JSON (etalii.adp spec 120, FR-040, contracts/engraving.md): read before a
%% score with -dinclude-settings=dump.ly, it writes for each book the pages, the systems with the bar each starts with,
%% and every note and rest with its staff, bar, place in the bar, pitch, duration and position, to the file the
%% environment's DUMP_OUT names (a book after the first adds its number). The engraving itself is LilyPond's own.

#(use-modules (ice-9 format))

%% each staff, by its staff line, with its number in the order LilyPond made the staves and its name
#(define dump-staves (make-hash-table))
#(define dump-staff-count 0)
#(define dump-book-count 0)
%% a staff line is broken into a piece per system; its name is kept on the whole of it
#(define (dump-staff-of grob)
  (and (ly:grob? grob) (hashq-ref dump-staves (or (ly:grob-original grob) grob) #f)))

#(define (dump-text value)
  (cond ((string? value) value)
        ((markup? value) (markup->string value))
        (else "")))

%% the bar a note or rest is in as the score prints its number, which \set Score.currentBarNumber can change, and
%% where in the bar it is
#(define dump-bars (make-hash-table))
#(define (dump-when context grob)
  (hashq-set! dump-bars grob
    (cons (ly:context-property context 'currentBarNumber 1) (ly:context-property context 'measurePosition))))

#(define (dump-staff-engraver context)
  (let ((number #f))
    (make-engraver
      ((initialize engraver)
        (set! dump-staff-count (1+ dump-staff-count))
        (set! number dump-staff-count))
      (acknowledgers
        ((staff-symbol-interface engraver grob source-engraver)
          (hashq-set! dump-staves grob
            (cons number (dump-text (ly:context-property context 'instrumentName)))))
        ((note-head-interface engraver grob source-engraver) (dump-when context grob))
        ((rest-interface engraver grob source-engraver) (dump-when context grob))
        ((multi-measure-rest-interface engraver grob source-engraver) (dump-when context grob))))))

#(define (dump-quote text)
  (call-with-output-string
    (lambda (port)
      (write-char #\" port)
      (string-for-each
        (lambda (c)
          (cond ((char=? c #\") (display "\\\"" port))
                ((char=? c #\\) (display "\\\\" port))
                ((char<? c #\space) (format port "\\u~4,'0x" (char->integer c)))
                (else (write-char c port))))
        text)
      (write-char #\" port))))

#(define (dump-number x) (format #f "~,2f" x))

%% the pitch as LilyPond writes it in absolute octaves, in the Dutch names: c' is middle C
#(define (dump-pitch pitch)
  (let* ((step (ly:pitch-notename pitch))
         (alter (ly:pitch-alteration pitch))
         (octave (ly:pitch-octave pitch))
         (name (list-ref '("c" "d" "e" "f" "g" "a" "b") step))
         (accidental (cond ((= alter -1) "eses") ((= alter -3/4) "eseh") ((= alter -1/2) "es") ((= alter -1/4) "eh")
                           ((= alter 1/4) "ih") ((= alter 1/2) "is") ((= alter 3/4) "isih") ((= alter 1) "isis") (else "")))
         (marks (if (>= octave 0) (make-string (1+ octave) #\') (make-string (- (1+ octave)) #\,))))
    ;; e and a take their flats as es and as, their double flats as eses and ases
    (string-append
      (if (and (member name '("e" "a")) (string-prefix? "es" accidental)) (string-append name (string-drop accidental 1))
        (string-append name accidental))
      marks)))

#(define (dump-moment moment)
  (let ((main (ly:moment-main moment)) (grace (ly:moment-grace moment)))
    (format #f "~a/~a~a" (numerator main) (denominator main)
      (if (zero? grace) "" (format #f "~a~a/~a" (if (< grace 0) "" "+") (numerator grace) (denominator grace))))))

%% a note or rest of a system: what it is, its staff, bar and place in the bar, and where it is
#(define (dump-event grob system)
  (let* ((cause (event-cause grob))
         (location (hashq-ref dump-bars (or (ly:grob-original grob) grob) #f))
         (staff (dump-staff-of (ly:grob-object grob 'staff-symbol #f)))
         (kind (cond ((grob::has-interface grob 'note-head-interface) "note")
                     ((grob::has-interface grob 'multi-measure-rest-interface) "fullBarRest")
                     (else "rest")))
         (pitch (and cause (ly:event-property cause 'pitch #f)))
         (duration (and cause (ly:event-property cause 'duration #f))))
    (and location staff
      (string-append
        "{\"kind\": " (dump-quote kind)
        ", \"staff\": " (number->string (car staff))
        ", \"bar\": " (number->string (car location))
        ", \"at\": " (dump-quote (dump-moment (cdr location)))
        (if (and pitch (string=? kind "note")) (string-append ", \"pitch\": " (dump-quote (dump-pitch pitch))) "")
        (if duration (string-append ", \"duration\": " (dump-quote (ly:duration->string duration))) "")
        ", \"x\": " (dump-number (ly:grob-relative-coordinate grob system X))
        ", \"y\": " (dump-number (ly:grob-property grob 'staff-position 0))
        "}"))))

#(define (dump-system system-grob)
  (let* ((elements (ly:grob-array->list (ly:grob-object system-grob 'all-elements)))
         (bars (filter-map (lambda (g) (let ((l (hashq-ref dump-bars (or (ly:grob-original g) g) #f))) (and l (car l))))
                           elements))
         (staves (sort (delete-duplicates
                         (filter-map (lambda (g) (and (grob::has-interface g 'staff-symbol-interface)
                                                      (dump-staff-of g))) elements))
                       (lambda (a b) (< (car a) (car b)))))
         (events (filter-map (lambda (g)
                               (and (or (grob::has-interface g 'note-head-interface)
                                        (grob::has-interface g 'rest-interface)
                                        (grob::has-interface g 'multi-measure-rest-interface))
                                    (not (grob::has-interface g 'tab-note-head-interface))
                                    (dump-event g system-grob)))
                             elements)))
    (list (if (null? bars) 0 (apply min bars)) staves events)))

#(define (dump-write layout pages)
  (let* ((out (getenv "DUMP_OUT"))
         (number (begin (set! dump-book-count (1+ dump-book-count)) dump-book-count)))
    (if out
      (let ((port (open-output-file (if (= number 1) out (format #f "~a.~a" out number))))
            (systems '()))
        (format port "{\"lilypond\": ~s, \"book\": ~a, \"pages\": [" (lilypond-version) number)
        (let page-loop ((pages pages) (first-page #t))
          (if (pair? pages)
            (let* ((page (car pages))
                   (lines (filter-map (lambda (line) (ly:prob-property line 'system-grob #f))
                                      (ly:prob-property page 'lines '()))))
              (format port "~a{\"number\": ~a, \"systems\": [" (if first-page "" ", ")
                (ly:prob-property page 'page-number 0))
              (let line-loop ((lines lines) (first-line #t))
                (if (pair? lines)
                  (let ((dumped (dump-system (car lines))))
                    (set! systems (cons dumped systems))
                    (format port "~a{\"firstBar\": ~a, \"staves\": [~a]}" (if first-line "" ", ") (car dumped)
                      (string-join (map (lambda (s) (string-append "{\"number\": " (number->string (car s))
                                                                   ", \"name\": " (dump-quote (cdr s)) "}"))
                                        (cadr dumped)) ", "))
                    (line-loop (cdr lines) #f))))
              (display "]}" port)
              (page-loop (cdr pages) #f))))
        (display "], \"events\": [\n" port)
        (display (string-join (append-map caddr (reverse systems)) ",\n") port)
        (display "\n]}\n" port)
        (close-port port)))))

%% what LilyPond 2.26 no longer knows, convert-ly does not rewrite, and an example still writes, as its own version meant
%% it: Haydn's Op. 76 has \deprecatedcresc, a crescendo written as the text "cresc."
deprecatedcresc = \crescTextCresc

\paper {
  #(define (page-post-process layout pages) (dump-write layout pages))
}

\layout {
  \context { \Staff \consists #dump-staff-engraver }
  \context { \RhythmicStaff \consists #dump-staff-engraver }
  \context { \DrumStaff \consists #dump-staff-engraver }
}
