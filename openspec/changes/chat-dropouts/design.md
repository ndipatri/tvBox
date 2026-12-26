# Design

## Trying again

Only trouble of the kind `unreachable` that the Port marks `again` (a name that can't be looked up, no connection) is tried more than twice: nothing was sent, so nothing can be paid for or done twice. One lookup can itself take 20 seconds to fail, so there is also an end by the clock: no new try once a minute has passed since the first. Meanwhile other phones get the usual `The box is busy`.

Not chosen: a name server of the box's own, or keeping the company's address. Both change how the whole box uses the internet, to fix one page.

## The question that failed

A turn is kept only once it is answered, as the companies refuse two turns from the person in a row. So the words of a failed question wait in `talk.unanswered`, and are put in front of the next question as one turn. Each is followed by a line from the box: it got no answer, and is to be done only if the person still wants it. Without that line, "Make the TV black" that failed could be done by a later "What's on?".

They are dropped once answered, and when the AI declined, cut its answer short, said nothing, or the company refused the request: there the question itself may be the trouble.
