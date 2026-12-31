# Analysis measures

What the numbers of the research area mean, exactly. The word comparison is
`backend/app/domain/text_compare.py`; its tests hold the examples of this page and others counted by
hand.

These measures count words. **They do not judge the text**:

- Changing many words is not changing the meaning. "I go yesterday" → "I went yesterday" changes a third of
  the words and none of the meaning; "I can go" → "I can't go" keeps every word and reverses it.
- So a low share of kept words is not a worse edit, nor a high one a faithful edit. There is no
  "fidelity" score here on purpose. `docs/fidelity-eval.md` looks at meaning, with a judge, on test texts.
- What was said is the transcript, with the speech service's own mistakes. Undoing one counts as a
  change like any other.

## Words

A **word** is a run of letters and digits. Before two texts are compared:

| What | Rule |
| --- | --- |
| Case | Ignored: `The` = `the`. |
| Punctuation | Ignored, never a word. The transcript's punctuation is the speech service's guess. |
| Hyphens | Separate: `well-known` = `well known`, two words. |
| Numbers | One word with their separators: `1,000.50`. `three` and `3` are different words. |
| Accents | Count: `cafe` and `café` are different. |
| Contractions | Count as their words: `don't` = `do not`, two words. `n't`, `'m`, `'re`, `'ve`, `'ll` always; `won't`, `can't`, `cannot`, `shan't` and `let's` too. |
| `'d` | Taken as `would`. For "I had" written `I'd`, that counts one change. |
| `'s` | Taken as `is` after it, he, she, that, there, here, what, who, where, how, when. After anything else it is a possessive, part of the word: `dog's`. For "it has" written `it's`, that counts one change. |

## Comparing two texts

**Kept** is the largest number of words that both texts have **in the same order** (the longest common
subsequence). From it:

| Measure | Definition |
| --- | --- |
| Words before, words after | words in the first and in the second text |
| Kept | as above |
| Left (removed) | words before − kept |
| Came (added) | words after − kept |
| Kept, % | kept ÷ words before. Empty when there are no words before. |

A word that was only moved counts once as left and once as came. A repeated word counts each time it is said.

### Example

> **Before** (21 words): um so last summer I go to the coast with my family and uh we we stay in a small house
>
> **After** (16 words): Last summer, I went to the coast with my family. We stayed in a small house.

Kept, 14: *last summer I · to the coast with my family · we · in a small house*. Left, 21 − 14 = 7: *um, so,
go, and, uh, we, stay*. Came, 16 − 14 = 2: *went, stayed*. Kept share, 14 ÷ 21 = 67%.

## Sentences and hesitations

- **Sentences** of the second text: stretches with at least one word, closed by `.`, `!`, `?`, `…` before a space,
  or by a blank line. An abbreviation such as `Dr. Smith` counts one too many. Not given for what was said,
  whose punctuation is a guess.
- **Words per sentence**: words after ÷ sentences.
- **Hesitations**, by the language spoken. English: `um`, `umm`, `uhm`, `uh`, `uhh`, `er`, `erm`, `ah`, `eh`, `hm`,
  `hmm`, `mm`. French: `euh`, `euhm`, `heu`, `hum`, `ah`, `eh`, `hm`, `hmm`, `mm`. Portuguese: `ã`, `ãh`, `ãhn`, `ahn`,
  `hã`, `hum`, `uhm`, `uh`, `ah`, `eh`, `hm`, `hmm`, `mm`; not `um`, which is an article, nor `é`, a verb. "Taken out" are those among
  the words that left. Some speech services already leave them out of the transcript, so zero does not
  mean the person did not hesitate. `like`, `you know` and repeated words are not in the list: they can be meant.

## A document

- Recordings are compared one by one, and a document's counts are the **sum** of its recordings'. Shares
  and averages are worked out from the sums.
- A recording without a text at one of the two levels is left out of both sides, and the screen says how many
  were compared.
- The manual edit is one text for the whole document, so it is compared whole.
- The text of a level is the one the document has **now**. It may not be the AI's first answer, if the
  participant made that version again.
- When the AI could not edit a recording, its text is the transcript, and counts as all kept.
- On screen, a contraction of which only half changed is marked whole.

## The overview

Every number obeys the filters and leaves out documents in the trash and people on the team. Nothing here is a
statistical test.

| Number | How it is made |
| --- | --- |
| Participants, documents, recordings, minutes | Those with at least one recording in the filters. Recordings without a known duration are missing from the minutes, and the screen says how many. |
| Use per day | Days begin in the time zone chosen in the profile panel, which the page names. From 120 days on, by week, starting on Monday. |
| Use of each level | Recordings that **have a text** at the level now, and recordings **made** at it. The first counts versions made later too. |
| Words kept | **By participant.** Kept ÷ words before, over all the recordings of one participant; then the median and the quartiles of the participants. |
| Editing time | **By recording**, at the level it was recorded at: the median and the 95th percentile. Only the first edit, when the recording ended; not versions made later. |
| Groups side by side | The numbers above for each group, plus the recordings per participant (median) and the median editing time at all levels. A recording is in the group its author was in **when it was made**, so someone who changed group counts in both, with what they recorded in each. "In no group" has the rest. |
| How recordings ended | From the usage events (`docs/usage-events.md`), so recordings that were not saved count too. Guests and the time before the events are missing. |

**By participant or by recording** give different answers. Example: Ana recorded 9 times and the AI kept half
of her words; Ben recorded once and it kept them all. By recording the median is 50%; by participant it is 75%. Words
kept describes how the AI treats people, so each person weighs the same. Editing time describes the service, so
each recording does.

**Small samples.** A median needs 3 values and the 95th percentile 20. Below that the screen shows the size of
the sample and "Not enough data". These are the smallest numbers with any meaning, not a promise that
the sample is large enough for a conclusion.

The word counts of each text are kept in `text_measures` with the version of the calculation
(`VERSION` in `text_compare.py`), and counted again when the text or the calculation changes. **Change `VERSION` with
any change of the rules above.** The first time, a large study takes several requests; the screen says how many
texts are missing.
