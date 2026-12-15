# Demo script: ADGM rules on SelfGraph (about 2.5 minutes, read in your own voice)

**[Screen: home page, empty]**
Regulations depend on other regulations. In Abu Dhabi's financial rulebooks, a refund rule says "subject to Rules 19.17.1, 19.17.2 and 19.18.1". The exceptions live in those other rules. Miss them and you give a compliance answer that's wrong.

**[Type the question: "If an unauthorised payment is reported late, must the provider still refund it?" and press Trace the rules]**
Normal AI search finds the rule that sounds like my question. It doesn't follow the "subject to" references, because the rules they point to don't sound like my question.

**[Answer appears; point at the path map]**
SelfGraph stores every cross-reference as an edge in HydraDB. Here's the path. Search found the refund rule on top. The graph followed its citations down to 19.17.1 and 19.17.2. The amber ones are rules plain search would have missed.

**[Point at a rank strip under an amber card]**
This bar shows where plain search ranked that rule, far past what it would read.

**[Hover a [3] citation in the answer]**
Every sentence cites its rule, and you can see the exact text.

**[Point at "Also cites, not read" and the answer's last line]**
And it tells you what it didn't check. Rule 19.18.1 is cited but wasn't read, so the answer says so. A compliance officer knows exactly where to look next.

**[Open "How we measured"]**
We tested on the benchmark's official test split: 502 questions, each needing two rules, run once. Same text, same reading budget, same Claude model. The only difference is the graph. Plain hybrid search finds both rules 78.5% of the time. SelfGraph finds them 88.6% of the time. [Say the answer-accuracy line from the page.]

**[Back to home]**
The citations came from the rule text, plus SelfGraph with Claude Haiku reading the ones regex couldn't parse, and those are labelled so you know to check them. `make eval` reruns every number.

SelfGraph: answers that show their path.
