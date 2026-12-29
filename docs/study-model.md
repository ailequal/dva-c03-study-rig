# The study model

This page explains how the `study-rig` application decides what to show you and how it measures your progress. It is for learners who want to know what a number means, and for authors who want to know what their content does in the application.

Every rule and number on this page comes from the code of the application. For a first walk through the pages, read the [tutorial](tutorial.md). For the meaning of a single word, see the [glossary](glossary.md).

For authors: the application reads the content when it starts, and it ties your progress to the content by ID only. [What changes when content changes](#what-changes-when-content-changes) says what each kind of edit does to the progress of a learner.

## Words this page uses

The application takes the names of the outline levels from the certification file. The Git sample names them Domain, Task, and Skill, and this page uses those words. Your certification can use other names. See [the certification file](certification-file.md).

- A **Domain** is a first-level item of the outline. Domains carry the exam weights.
- A **Task** is a tile: an item of the level that the home page shows as tiles. By default this is the level above the last one.
- A **Skill** is a last-level item. Every question and every exercise is tagged with one Skill. A question can also be tagged with none.

A **bank** is one file of questions. The pages of the application call a bank a "question set".

Three more words describe questions:

- A **background question** is tagged with no Skill. It is outside the outline.
- A **legacy question** has the status `legacy`. No session asks it. Its own page still shows it, with a "Legacy" badge.
- An **eligible question** is neither background nor legacy. Only eligible questions count for the tiles, the readiness, and the exam simulation.

A **study day** is the day that an answer or a card review counts for. It starts at 04:00 by default, not at midnight. See [Study days and the time zone](#study-days-and-the-time-zone).

## What the application knows about a question

The application stores every answer you give: the question, the options you selected, whether the answer was correct, the time, and the study day. Everything else about a question is computed from these answers.

An answer is correct when you selected exactly the right options. A question with several right options is all or nothing.

### New, learning, and learned

Each question has one of three states. The pages show them as "New", "Learning", and "Learned".

| State    | Rule                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------- |
| New      | You never answered the question.                                                               |
| Learned  | Your last 3 answers were correct, and these 3 answers fall on at least 2 different study days. |
| Learning | Every other case.                                                                              |

Some consequences:

- Three correct answers on one day do not make a question learned.
- One wrong answer sends a learned question back to "Learning". It needs 3 correct answers in a row again.
- Answers from every kind of session count the same: practice, due questions, mistakes review, exam simulation, recap, and "Study now".
- A question that a session showed but that you did not answer stays "New". This includes a question left unanswered in an exam simulation.

"Learned" is the word of the application for a question you have mastered. The word "mastery" belongs to the tiles. See [Mastery of a tile](#mastery-of-a-tile).

### Bookmarks, notes, and marks for review

- A **bookmark** belongs to a question and stays until you remove it. The practice filter "Bookmarked" selects bookmarked questions.
- A **note** is your own text on a question, up to 4000 characters. It changes nothing in the selection.
- **Mark for review** exists only in an exam simulation. It puts a flag on the question in the list of that exam, so you can find it again before you submit. It is stored with that exam only.

## Study modes

The Guide page of the application lists the same modes, with the time each one takes.

### Study now

"Study now" is the daily session, started from the "Today" card of the home page. It is for keeping what you learned, with one button.

The session takes cards first, then questions:

1. Up to 10 due cards, the oldest due day first.
2. Up to 5 new cards.
3. Up to 10 due questions, the most overdue first.
4. When fewer than 5 questions are due, new questions until the session has 5 questions. They come first from the next topic of your active study path, then from all other questions you never answered. Both groups are in random order.

The cards come from today's card queue, so the daily card limits apply. See [The flashcard schedule](#the-flashcard-schedule). A new question must be eligible, and it must belong to the bank that the setting "Default question set" names.

The home page shows an estimate of the time: 20 seconds for each card and 90 seconds for each question, rounded up to a whole minute.

After the session, "Study more" builds a new session from what is still due and still new. When nothing is left, the home page says "Today's study is done."

### Quiz: Practice

Practice is for exam-style questions that you choose, with the answer and the explanation after each one.

You choose:

- The bank, when the content has more than one.
- The Tasks. No Task selected means every Task.
- One Skill, when you start from the "Practice" link of a Skill on a tile.
- A filter: "All questions", "Never seen", "Wrong before", or "Bookmarked".
- "Only questions with a block of code or text to read". The form shows this switch when the content has such a question.
- The number of questions, from 1 to 200. The default is 10.

The session is a random draw from the questions that match. Legacy questions never match. Background questions match only when the setting "Include background questions in practice" is on.

An answer is final. The score of the session is the number of correct answers divided by the number of answered questions. "End session now" ends it early, and the questions you did not reach do not count.

### Quiz: Due questions

"Due questions" is for questions you answered before whose review day has come. It takes them in review order, the most overdue first, without shuffling. You choose only the number of questions, from 1 to 200.

The quiz form states the schedule in these words: "Every question you answer comes back on a schedule: after 3, 7, 16, 35, and then 75 days, one step for each day you answer it correctly. A wrong answer brings it back the next day."

The full rule is in [The review schedule of questions](#the-review-schedule-of-questions).

### Quiz: Mistakes review

"Mistakes review" takes every question whose last answer was wrong, in random order. A question leaves this list once you answer it correctly.

You can limit it by bank, Task, Skill, and "Only questions with a block of code or text to read", as in practice.

### Quiz: Exam simulation

The exam simulation rehearses the whole exam. Its number of questions, its time, and its pass mark come from the certification file, which can also turn the simulation off. The sample has 20 questions, 30 minutes, and a pass mark of 70%.

**How the questions are split over the Domains.** Each Domain gets a share of the questions in proportion to its weight:

1. Each Domain first gets the whole part of its share.
2. The questions left over go to the Domains with the largest fractions, one each. On a tie, the earlier Domain wins.

The sample has the weights 40%, 35%, and 25%, so an exam of 20 questions takes 8, 7, and 5. An outline without weights gives every Domain an equal share: 10 questions over 4 Domains become 3, 3, 2, and 2. A weight written as a range counts as its middle value. The certification file can also set a fixed split.

**Which questions the exam draws from.** The exam draws from every bank. It leaves out two kinds of questions:

- Legacy questions, which have the status `legacy`.
- Background questions, which are tagged with no Skill.

So an author keeps an old question out of the exam with the status `legacy`. A question that the content check reports with a problem is out too, because the application leaves it out of every page.

**How the questions are drawn.** In each Domain the exam draws at random, and it takes questions of your previous finished exam only when the Domain has too few others. Then it shuffles the whole exam.

When a Domain has too few questions, the exam is shorter by the missing number.

**Only questions I have never answered.** With this switch on, the exam draws only from questions without an answer. It starts only when every Domain has enough of them.

**The time.** The deadline is fixed when the exam starts, and it is stored. Leaving the page does not stop the clock. The quiz page offers "Continue the exam" while an exam is running. At the deadline the page submits the exam. An exam that nobody submitted is closed the next time the application looks at it, once the deadline is more than 60 seconds in the past. Its end time is then the deadline.

**The score.** During the exam you see no answers and no explanations, and you can change a selection until you submit. The score is the number of correct answers divided by the number of questions of the exam. An unanswered question counts as wrong. You pass when the score is equal to or higher than the pass mark.

**What an exam counts for.**

- A selection in an exam is a normal answer from the moment you make it, even before you submit. It counts for the state of the question, the review schedule, the daily goal, the readiness, and the stats. A changed selection replaces the earlier one.
- An unanswered exam question lowers the exam score, but it is not an answer for the rest of the application. It does not change the state of the question, the review schedule, or the daily goal.
- A finished exam is listed on the Stats page with its score, and it counts for the milestones about sessions and exams.

### Recaps

A recap is a short mix of cards and questions for one topic or one Task. A topic is one theory file.

This section is about the two recaps that you start yourself. "Study now" is stored as a recap too, and it has its own rules, in [Study now](#study-now).

| Part            | A topic recap                                               | A Task recap                                       |
| --------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| Exam trap cards | Up to 4 of the topic                                        | Up to 4, from the theory files that cover the Task |
| Fact cards      | Up to 3 of the topic                                        | Up to 3, from the theory files that cover the Task |
| Questions       | Up to 5 of the questions that link to the topic, not legacy | Up to 5 of the eligible questions of the Task      |

A theory file covers a Task when it lists a Skill of that Task. A recap does not use comparison cards.

The recap picks what you need most:

- Cards: first the cards you did not know at their last review, then new cards, then the others.
- Questions: first "Learning" questions, then "New", then "Learned".

Inside each of these groups the order is random. A topic with less content gives a shorter recap, and the page says so.

A recap counts like any other study. Its card reviews move the card schedules, and its answers are normal answers. "End the recap now" ends it early, and the items you did not reach do not count as mistakes.

The cards of a topic recap or a Task recap are extra practice. They do not use up the daily card limits.

### Study paths

A study path is an ordered list of topics, grouped in stages. It tells you which topic comes next. Paths are part of the content. See [content formats](content-formats.md).

"Follow this path on the home page" makes a path the active one. Only one path is active at a time. The home page then shows its next topic, which is the first topic that is not done. "Study now" also takes new questions from that topic first.

A topic becomes done through one finished recap of that topic:

| The recap had       | The topic is done when          |
| ------------------- | ------------------------------- |
| 3 or more questions | At least 3 answers were correct |
| 1 or 2 questions    | Every answer was correct        |
| No questions        | You knew every card             |

A done topic stays done. Task recaps and "Study now" do not make a topic done.

### Cards

The Cards page is the daily review of the flashcards: due cards first, then new cards. The cards come from three sections of every theory file. The application names the three types "Exam trap", "Fact or number", and "Comparison".

The page shows the front of a card. "Show answer" shows the back, and you grade yourself with "Knew it" or "Did not know it". A card you did not know comes back once at the end of the queue, marked "Once more". That second look is practice only and is not stored.

"Browse all cards" opens the deck: every card, with filters for topic, type, and state.

The rules are in [The flashcard schedule](#the-flashcard-schedule).

### Ordering puzzles

An ordering puzzle gives the steps of a process in a scrambled order, never in the correct one. You put them in order and press "Check", as often as you like. Each check marks every step as in place or misplaced.

After 3 checks you can show the solution. A puzzle counts as solved only when you find the order before the solution is shown.

### Find the bug

A find the bug snippet is a short piece of code, configuration, or other text in lines, with exactly one wrong line. You have 2 tries to pick it.

- The right line on the first or second try solves the snippet.
- A second wrong try shows the answer, and the snippet stays unsolved.
- After one try you can also press "Show the answer". The snippet then stays unsolved too.

### Matching pairs

A matching set has two columns. You connect each item on the left to its match on the right, and "Check" marks the wrong pairs.

The rules are those of the ordering puzzles: unlimited checks, the solution after 3 checks, and solved only when you find every pair before the solution is shown.

### Quick pick rounds

A round shows one-line requirements, each with three or four similar options. The title of this exercise comes from the certification file. It is "Which command?" in the sample and "Quick pick" by default.

A round takes 10 items, or fewer when fewer exist. It picks them in this order:

1. Items you never answered, in random order.
2. Items you missed last time, in random order.
3. The other items, the one with the oldest last answer first.

"Only the items I missed last time" limits the round to the second group.

The timer gives 15 seconds for each item and is on by default. The clock stops while the feedback shows. An answer that arrives late counts as no answer, and the item counts as missed. The application allows 1.5 seconds on top of the 15 for the network.

The options of an item are shuffled again for every round, whatever the setting for quiz sessions says. Rounds are a speed drill: they count toward nothing else. They do not change the tiles, the daily goal, or the stats.

### Theory pages

A theory page shows the study notes of one topic. From the page you can start a recap of the topic with "Recap it" and open "Its flashcards".

Each page shows the day its facts were last checked against the primary source. Once a new check is due, the page says so. Reading a theory page stores nothing.

### Tutor

The Tutor page explains how to start the tutor. The tutor is not part of the application. It is a skill for Claude Code, an assistant that runs in your terminal, and it asks you one question at a time about a topic or a Task. See [skills](skills.md).

The application stores nothing about tutor sessions. They do not count toward the stats, the daily goal, the cards, or the tiles. To record progress on a topic after a tutor session, run a recap of that topic.

## What changes when content changes

The application reads the content when it starts, and it ties your progress to the content by ID only. So the general rule is: progress follows the ID, not the text.

After a change of the content, run the author loop: `just format`, `just content-build`, `just check-content`, and `just up`. `just up` builds the application with the new content and starts it again. See [commands](commands.md) and [updating](updating.md).

Two cases leave content out of the application:

- **A question or an exercise with a problem.** When `just check-content` reports a problem of one question or one exercise, the application leaves that item out until you fix it. Its stored answers and tries stay, and they count again when the item is back.
- **A certification file or an outline with a problem.** The application then has no content. Every page shows "The content needs a fix" with the list of problems. Your progress is untouched.

### Questions

| Change                                             | What happens to your progress                                                                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| You edit the text, the options, or the explanation | Nothing. The answers, the state, the schedule, the bookmark, and the note stay.                                                                                |
| You change the right answer                        | Past answers keep the result they had when you gave them. They are not scored again.                                                                           |
| You tag the question with another Skill            | Its answers move with it to the tile of the new Task.                                                                                                          |
| You tag the question with no Skill                 | It becomes a background question. It leaves the tiles, the readiness, and the exam simulation. The coverage counts it on the line of the background questions. |
| You set the status to `legacy`                     | No session asks it anymore, the exam simulation included. It leaves the tiles, the readiness, and the coverage. Its history stays on its page.                 |
| You remove the question                            | Its answers stay in the database. Tiles, readiness, coverage, and the review schedule ignore them. Past sessions show their results without it.                |
| You change its ID                                  | The new ID is a new question without history. The old ID behaves like a removed question.                                                                      |
| You give a used ID to another question             | The other question takes over the answers, the bookmark, and the note of the old one.                                                                          |

So keep the ID of a question for its whole life, and do not use an ID again for a different question.

Answers to removed questions still count where the application counts answers and not questions: the totals at the top of the Stats page, the activity chart, the daily goals of past days, and the milestones.

### Banks

Removing a bank from the certification file removes all its questions, with the effects above. When the bank comes back with the same IDs, the history comes back too.

When the setting "Default question set" names a bank that no longer exists, it acts like "All sets".

### Flashcards

Cards are not written as cards. The application builds them from the theory files each time it starts, and gives each card two values:

- The **card ID** is built from four parts: the category and the file name of the theory file, the type of the card, the number of its table for a comparison card, and the front text. Upper and lower case, punctuation, and Markdown marks in the front text do not matter. [Content formats](content-formats.md#card-ids) describes the parts.
- The **content hash** is built from the full text of the card, front and back.

The schedule of a card is stored under the card ID.

| Change                                                        | Card ID                                | What happens                                                                          |
| ------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------- |
| You edit the back or the notes of a card                      | Same                                   | The card keeps its schedule. It shows an "Edited" badge until your next review of it. |
| You change only case, punctuation, or formatting of the front | Same                                   | The same as above.                                                                    |
| You change words of the front                                 | New                                    | The card is a new card. The old schedule stays in the database and is ignored.        |
| You rename or move the theory file                            | New                                    | Every card of the file is a new card.                                                 |
| You change the title of the theory file                       | New, for its fact cards                | The front of a fact card starts with the title of its theory file.                    |
| You add or remove a comparison table before another one       | New, for the cards of the later tables | The position of the table in its section is part of the ID.                           |
| You remove a card                                             | None                                   | Its schedule stays in the database and is ignored.                                    |

When a removed front text comes back unchanged, the card gets its old schedule back.

Reviews of removed cards still count for the daily goals of the days they happened on.

### Exercises

Ordering puzzles, find the bug snippets, matching sets, and quick pick items follow the same rule as questions. Their tries are stored under their IDs.

- An edited exercise keeps its state. A solved puzzle stays solved, even when you changed its steps.
- A removed exercise leaves the tiles and the rounds. Its row stays in the database.

### Topics, study paths, and the outline

- A finished recap is stored under the key of its topic, which is the folder and the name of the theory file. When you rename or move the file, the topic loses its "done" mark on the study paths and its "Last recap" date.
- A study path leaves out a topic that no longer exists.
- When you change the ID of a Task in the outline, its tile is built from the questions that are now tagged with its Skills. The "Last recap" date of the Task is stored under the old ID.

### The exam values

A change of the number of questions, the time, or the pass mark applies to the next exam simulation. A running exam keeps its questions and its deadline.

Stored exam scores do not change. The Stats page judges them against the current pass mark. A milestone that was reached stays reached.

For the formats of all these files, see [content formats](content-formats.md). When something looks wrong after a content change, see [troubleshooting](troubleshooting.md).

## How questions are chosen

| Mode            | Questions it can take                                                 | Order                                | Size                        |
| --------------- | --------------------------------------------------------------------- | ------------------------------------ | --------------------------- |
| Practice        | Not legacy, in the chosen bank, Tasks, and Skill, matching the filter | Random                               | 1 to 200, default 10        |
| Due questions   | Answered before, review day reached, not legacy                       | Most overdue first                   | 1 to 200, default 10        |
| Mistakes review | Last answer wrong, not legacy, in the chosen bank, Tasks, and Skill   | Random                               | 1 to 200, default 10        |
| Exam simulation | Eligible, from every bank                                             | Random in each Domain, then shuffled | From the certification file |
| Topic recap     | Linked to the topic, not legacy                                       | Learning, then new, then learned     | Up to 5                     |
| Task recap      | Eligible, tagged with a Skill of the Task                             | Learning, then new, then learned     | Up to 5                     |
| Study now       | Due questions, then eligible questions never answered                 | Due in review order, new ones random | Up to 10                    |

Practice, due questions, and mistakes review take background questions only when the setting "Include background questions in practice" is on. The exam simulation and the Task recap never take them. A topic recap takes the background questions that link to its topic, whatever the setting says.

The practice filters mean:

| Filter        | Questions it keeps                                    |
| ------------- | ----------------------------------------------------- |
| All questions | Every question that matches the other choices         |
| Never seen    | Questions without any answer                          |
| Wrong before  | Questions with at least one wrong answer, at any time |
| Bookmarked    | Questions with a bookmark                             |

"Wrong before" and the mistakes review differ. "Wrong before" keeps a question forever after one wrong answer. The mistakes review looks only at the last answer.

### The order of the options

With the setting "Shuffle answer options" on, quiz sessions and recaps show the options of a question in a shuffled order. The order is fixed for one session and changes from session to session. Each option keeps its letter, so the explanations still match.

Two kinds of questions keep their written order: True or False questions, and questions with an option that points at a position, such as "all of the above".

## The review schedule of questions

Every answered question has a review day. The application computes it from your answers each time, and stores no schedule for questions.

The schedule counts the different study days with a correct answer since your last wrong answer. The day of the wrong answer itself does not count, even when you answered correctly later that day.

| Days with a correct answer since the last wrong answer   | The question is due again after |
| -------------------------------------------------------- | ------------------------------- |
| 0 (the last answer was wrong, or corrected the same day) | 1 day                           |
| 1                                                        | 3 days                          |
| 2                                                        | 7 days                          |
| 3                                                        | 16 days                         |
| 4                                                        | 35 days                         |
| 5 or more                                                | 75 days                         |

The interval counts from the study day of the last answer. So a question you answer correctly for the first time is due 3 days later, and a question you answer wrong is due the next day.

Several correct answers on one day count as one day. Every answer moves the schedule, in any kind of session, even before the review day.

The order of the due questions is: the oldest due day first, then the questions whose last answer was wrong, then by question ID.

## The flashcard schedule

The flashcards use a fixed ladder of 6 steps. There is no ease factor and no other tuning. Each card has a step and a due day.

| Step | Due again after | State of the card |
| ---- | --------------- | ----------------- |
| 1    | 1 day           | Learning          |
| 2    | 3 days          | Learning          |
| 3    | 7 days          | Learning          |
| 4    | 16 days         | Learned           |
| 5    | 35 days         | Learned           |
| 6    | 75 days         | Learned           |

A card that you never reviewed is "New". A card counts as "Learned" from step 4.

### The two grades

| Grade           | Key | What happens                                                                           |
| --------------- | --- | -------------------------------------------------------------------------------------- |
| Knew it         | 2   | The card climbs one step, up to step 6, and is due after the interval of the new step. |
| Did not know it | 1   | The card goes back to step 1 and is due the next day.                                  |

More rules:

- A new card goes to step 1 with either grade, and is due the next day.
- A card climbs at most one step on one study day. A second "Knew it" on the same day keeps the step and the due day.
- "Did not know it" on a card that already had a schedule counts as a lapse, once a day at most. The application stores the number of lapses and shows it nowhere.
- A review in a recap or in "Study now" follows the same rules as a review on the Cards page.

### The daily queue and its limits

The queue of a day has two parts:

1. The due cards, the oldest due day first. The setting "Maximum due cards" caps them at 60 a day by default. The cards beyond the cap stay due for the next days.
2. The new cards, up to the setting "New cards per day", 15 by default.

Reviews you already did today use up the limits. A due card you reviewed today counts against the cap of due cards. A card you saw for the first time today counts against the limit of new cards.

Reviews on the Cards page and in "Study now" count against the limits. Reviews in a topic recap or a Task recap do not.

### The order of new cards

New cards arrive in an order that mixes topics and card types:

1. Theory files with the priority `high` come first, then `medium`, then `low`.
2. Inside one priority, the queue takes one card from each theory file in turn.
3. Inside one theory file, the card types alternate: exam trap, fact, comparison. Each file starts with another type than the file before it.

So the first days cover neither one topic only nor one card type only.

## Mastery of a tile

Each tile of the home page is one Task. Its bar shows the mastery of the Task:

```text
mastery = (learned questions + solved exercises) / (questions + exercises)
```

- The questions are the eligible questions tagged with a Skill of the Task.
- The exercises are the ordering puzzles, the find the bug snippets, and the matching sets tagged with a Skill of the Task. Each solved one adds as much as one learned question.
- Quick pick rounds do not count.
- Flashcards do not count.

For example, a Task has 8 questions and 2 exercises. With 3 learned questions and 1 solved exercise, its mastery is 4 of 10, or 40%.

### Levels

| Level       | Rule                                                     | Left border of the tile |
| ----------- | -------------------------------------------------------- | ----------------------- |
| Not started | No question of the Task answered and no exercise checked | None                    |
| Started     | Mastery under 40%                                        | Amber                   |
| Halfway     | Mastery from 40% to under 80%                            | Blue                    |
| Strong      | Mastery of 80% or more                                   | Green                   |

One answered question or one checked exercise is enough to leave "Not started".

### Other marks on a tile

- "3 of 8 learned" counts the learned questions and the eligible questions of the Task.
- "1 of 2 exercises solved" appears when the Task has exercises.
- A warning sign appears when the accuracy of the Task is under 60%, and you answered at least 5 of its questions. The accuracy is the share of answered questions whose last answer was correct.
- An open tile lists the Skills of the Task, each with its learned questions and its accuracy. A Skill with fewer than 3 questions shows "few questions".

## The numbers on the home page and the Stats page

### Readiness

Readiness is an estimate of how you would score on questions you have not seen. It is not a prediction of the exam result.

1. For each Domain, the application takes your first answer to each eligible question. A first answer comes before you had seen the question, as on the exam.
2. It keeps the 40 most recent first answers of the Domain.
3. The accuracy of the Domain is the share of correct answers among them. A Domain needs at least 10 first answers to have an accuracy.
4. Readiness is the average of the Domain accuracies, weighted with the weights of the Domains.

For example, the sample has the weights 40%, 35%, and 25%. With Domain accuracies of 80%, 60%, and 72%, readiness is 71%.

Until every Domain has 10 first answers, there is no estimate. The Stats page then says how many answers each Domain still needs. Answering a known question again never raises readiness. Only first answers to more questions move it.

The Stats page shows a second number below the chart, "With your last answer to each question instead". It uses the same weights, with the last answer to every answered question of a Domain. It shows how well you remember the questions you have seen, and is usually higher.

Both numbers stand next to the pass mark of the exam simulation.

### Exam shares and weights

The weights of the Domains drive two numbers. The exam simulation splits its questions by them, and readiness weights the Domain accuracies with them. An outline without weights gives every Domain the same weight in both.

When the outline has weights, the application shows them next to the Domains: on the home page, on the quiz form, and on the readiness chart. The quiz form also lists how many questions of the exam simulation come from each Domain.

The application does not compare the number of questions in your banks with the weights. The content toolkit has a report for that. See [commands](commands.md).

### Daily goal

The ring in the header shows the daily goal. It has two parts:

- **The card target.** It is fixed at your first visit of the study day: the due cards and the new cards of today's queue, plus the cards you already reviewed that day.
- **The question target.** It is the setting "Daily question goal", 10 by default. A change of the setting applies to the current day. Past days keep the goal they had.

Every different card you review on that day counts for the card part, in any review. Every answer you give counts for the question part, in any session.

The ring fills by this share:

```text
ring = (cards done + answers given) / (card target + question target)
```

Each part counts up to its own target. For example, with 15 cards and 10 questions as targets, 15 reviewed cards and 4 answers fill the ring to 19 of 25, or 76%.

The goal is met when both parts reach their targets. A day without cards in the queue is met on the questions alone.

### Streak

The flame next to the ring counts the days in a row with the daily goal met.

- The streak ends today, or yesterday when today's goal is not met yet. So a day that is not over does not break it.
- One past day without the goal met breaks it.
- The best streak is the longest run of days so far. The Stats page shows both.

### Milestones

The Stats page lists the milestones below. Each one is reached once, stored with its time, and never taken back.

| Milestone, as the sample shows it | Reached when                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| First session finished            | One session of any kind is finished: a quiz, an exam simulation, a recap, or "Study now"             |
| 100 answers given                 | You gave 100 answers                                                                                 |
| 100 questions learned             | 100 questions are "Learned"                                                                          |
| 250 cards learned                 | 250 cards are at step 4 or higher                                                                    |
| First exam simulation finished    | One exam simulation is finished                                                                      |
| An exam simulation at 70% or more | Your best exam score reaches the pass mark. The title names the pass mark of the certification file  |
| A streak of 7 days                | Your best streak is 7 days                                                                           |
| A streak of 30 days               | Your best streak is 30 days                                                                          |
| Every tile started                | No tile is "Not started"                                                                             |
| Every tile of one domain strong   | Every tile of one Domain is "Strong". The title names the first level of your outline, in lower case |

When the tiles are the first-level items, the last title is shorter: "One domain strong", with the name of that level.

A quiz or a recap that you end early counts as finished. Quick pick rounds and exercises are not sessions, so they reach no milestone of their own.

### Weak areas

The application points at weak areas in four places:

- The warning sign on a tile. See [Other marks on a tile](#other-marks-on-a-tile).
- "Accuracy per task" on the Stats page. It uses the last answer to each eligible question and lists the weakest Task first. Tasks without answers come last.
- "Most missed" on the Stats page: the 10 questions with the most wrong answers. On a tie, the question you answered most recently comes first.
- "Never answered" under the readiness chart: the eligible questions of each Domain without an answer.

### Other numbers of the Stats page

- **Coverage** counts the eligible questions of each Domain as new, learning, and learned. Background questions have their own line.
- **Activity** shows the answers of each study day for the last 30 days.
- **Exam simulations** lists every finished exam with its score and "Pass" or "Below". The badge compares the score with the current pass mark.

## Study days and the time zone

A study day starts at a set hour, 04:00 by default. An answer at 01:30 counts for the day before. So a late session counts for the day it started on. The setting "A new day starts at (hour)" takes a value from 0 to 12.

The application compares the hour on your local clock with the start hour. A change to or from daylight saving time does not move the start of the day.

The time zone follows your browser. The browser sends it on the first page, and again when it differs from the stored one. Until then the application uses UTC, and it stores no daily goal.

Each answer and each card review is stored with its study day. A later change of the start hour or of the time zone does not move past answers and reviews to another day.

Study days drive the daily goal, the streak, the due days of cards and questions, the rule of two different days for a learned question, and the activity chart.

## What is stored and where

Your progress is in one file, `data/progress.sqlite`, in the folder of your copy of `study-rig`. It is a SQLite database. Nothing leaves your machine.

While the application runs, the newest changes can sit in two companion files next to it. Use the backup command instead of copying the file by hand. Backup, restore, and reset are in [commands](commands.md).

The sample that the demo command starts does not keep its progress.

| Group of data       | What is kept                                                                                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sessions            | Every session of the five kinds: practice, due questions, mistakes review, exam simulation, and recap. "Study now" is stored as a recap. A session keeps its setup, its questions and cards in the order shown, its times, and its score. |
| Answers             | Every answer: the question, the selected letters, correct or not, the time, and the study day.                                                                                                                                            |
| Bookmarks and notes | The bookmark and the note of each question.                                                                                                                                                                                               |
| Cards               | The schedule of each card you reviewed, and every card review with its result and its study day.                                                                                                                                          |
| Finished recaps     | Every finished recap and every finished "Study now" session: its target and its counts.                                                                                                                                                   |
| Daily goals         | The targets of each study day, and whether the goal was met.                                                                                                                                                                              |
| Exercises           | Your tries of each ordering puzzle, find the bug snippet, and matching set. Every quick pick round with its answers.                                                                                                                      |
| Milestones          | The milestones reached, each with its time.                                                                                                                                                                                               |
| Settings            | Every setting you changed, the time zone, and the active study path.                                                                                                                                                                      |

The application never stores:

- The content. Questions, cards, exercises, and theory pages are read from the Markdown files when the application starts. The database refers to them by their IDs.
- The review schedule of questions, the state of a question, mastery, readiness, and the streak. They are computed from the stored answers and reviews each time.
- Tutor sessions.
- Which theory pages you read.
- The repeat of a card marked "Once more".

For the tables behind these groups, and for the structure of the code, see [architecture](architecture.md#the-database-schema-and-the-migrations).

## Settings

The Settings page holds these settings. They are stored with your progress.

| Setting                                  | Default           | Values                         | What it changes                                                                                                                                    |
| ---------------------------------------- | ----------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default question set                     | All sets          | All sets, or one bank          | The bank preselected on the quiz form, and the bank that "Study now" takes new questions from. Shown only when the content has more than one bank. |
| Shuffle answer options                   | On                | On, off                        | The order of the options in quiz sessions and recaps.                                                                                              |
| Include background questions in practice | Off               | On, off                        | Whether practice, due questions, and mistakes review take background questions.                                                                    |
| Daily question goal                      | 10                | 1 to 100                       | The question target of the daily goal.                                                                                                             |
| New cards per day                        | 15                | 0 to 50                        | The limit of new cards in the daily queue.                                                                                                         |
| Maximum due cards                        | 60                | 10 to 500                      | The cap of due cards in the daily queue.                                                                                                           |
| Theme                                    | Follow the system | Follow the system, Light, Dark | The colors of the application.                                                                                                                     |
| A new day starts at (hour)               | 4                 | 0 to 12                        | The hour at which a study day starts.                                                                                                              |

Two more values are stored as settings and have no field on the page:

- The time zone. It follows your browser.
- The active study path. You set it on the page of a path. By default no path is active.
