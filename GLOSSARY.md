# Hablemos

A conversation practice app: a **Learner** talks with an AI **Tutor** in Spanish about a chosen **Topic**, and gets corrections and a **Recap** along the way.

## People

**Learner**:
The person practising Spanish. For now there is exactly one, allowed in by email.
_Avoid_: User, student, account

**Tutor**:
The AI conversation partner, a native Spanish speaker persona ("Lucía", or "Carmen" for the news) who talks with the **Learner** at their **Level**.
_Avoid_: Bot, assistant, AI, teacher

## Session

**Session**:
One sitting of practice on one **Topic**: a **Conversation** followed by a **Recap**. It lives only as long as the browser tab and is never saved.
_Avoid_: Lesson, chat

**Topic**:
The subject a **Session** is about, such as food or travel. Chosen from a list or typed by the **Learner** at the start.
_Avoid_: Theme, scenario (a **Scenario** is a different, later concept)

**Story**:
One current news item, with a headline, a short summary and a link, that a news **Session** is about.
_Avoid_: Article (the **Tutor** never sees the full text)

**Level**:
The CEFR level the **Tutor** speaks at, from A1 to C1. The **Learner** can change it at any time.
_Avoid_: Difficulty

**Reply length**:
How much the **Tutor** says in one **Turn**: short, medium or long. Independent of the **Level**.

**Conversation**:
The back-and-forth of **Turns** inside a **Session**, starting with a short **Warm-up**.
_Avoid_: Dialogue, thread

**Warm-up**:
The first one or two **Tutor** turns of small talk before the **Conversation** settles into the **Topic**.

**Turn**:
One message in the **Conversation**, either by the **Tutor** or by the **Learner** (spoken or typed).
_Avoid_: Message, utterance

**Session budget**:
The most tokens one **Session** may spend. When it runs out, the **Learner** can only finish the **Session**.
_Avoid_: Token cap, quota

## Learning aids

**Gloss**:
A natural English rendering of one **Tutor** turn, hidden until the **Learner** asks for it.
_Avoid_: Translation, subtitle

**Hint**:
Help with one word the **Learner** taps in a **Tutor** turn: its dictionary form, its meaning there, and a short Spanish example.
_Avoid_: Definition, lookup, translation

**Recast**:
The **Tutor** repeating the **Learner**'s words correctly inside its reply, without saying it is correcting anything.
_Avoid_: Correction (too broad), fix

**Mistake**:
One error the **Tutor** found in a **Learner** turn, with its **Mistake category** and a short explanation.
_Avoid_: Error note, issue

**Mistake category**:
The kind of **Mistake**: gender and agreement, ser vs. estar, verb tense, vocabulary, or other.

**Recap**:
The end-of-**Session** summary: new words, **Mistakes** grouped into patterns, and a suggested next **Topic**.
_Avoid_: Report, summary, review

## Later

**Scenario**:
A goal-based roleplay with a success condition, such as checking into a hotel. Not built yet.
_Avoid_: Topic
