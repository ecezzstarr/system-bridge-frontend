# Flame personal conversation study — 26 December 2026

A participant is a person before a work role. The separate **Just talk** mode
now uses native, Weave-owned conversation knowledge for ordinary life even
when external model assistance is unavailable. It can listen, respond to
common feelings and everyday questions, reason through study, relationships,
family, work, planning and money pressure, perform bounded arithmetic, draft
simple words without sending them and continue a recent personal topic.

## What has actually changed

- The native listening function recognizes 15 practical personal topic
  families, explicit ordinary questions and a bounded arithmetic pattern.
  When it cannot answer reliably, it asks for the relevant context rather than
  inventing facts or requiring external assistance.
- Recent **native personal** turns inform a follow-up; work conversations and
  model-assisted turns do not. It does not infer traits, diagnose, promise
  financial results, or claim knowledge of another person's private records.
- Basic native personal conversation remains free under the existing meter;
  deliberate Presence reflection/practice still uses its existing native
  allowance, and optional external assistance remains explicitly opted-in.
  No financial action, work execution or provider traffic is introduced.
- Safety-sensitive personal disclosures receive immediate, non-diagnostic
  support and direction to human or emergency help even if prefixed as a
  reflection. This is not a medical or crisis-service replacement.
- The user’s own saved personal and work conversation boundaries, clearing
  controls and existing account isolation remain intact.

## Companion study data — review only

[Personal study supplement](../flame-model/personal-study-candidate-20261226.jsonl)
contains 24 synthetic training dialogues (48 assistant turns; 1,645 assistant
words) and eight separate validation dialogues (16 turns; 521 assistant words).
[Reserved evaluation prompts](../flame-model/personal-study-holdout-20261226.json)
contains twelve independent cases and rubrics. These are authored synthetic
examples, never actual participant chats. Every corpus row is deliberately
unapproved; the split audit finds zero duplicate or near-duplicate flags, not
proof of model quality. The supplement is not a replacement for the prior
10,000+ word gate or a trained checkpoint.

Administrations reviews source and consent, combines non-overlapping
approved material offline, and follows the private [Flame production
handbook](administrations-flame-production-handbook.md). Keep validation and
holdouts separate. Do not auto-import, activate a model, train on participants'
private conversations, or label a model ready from these counts.

The immediate advancement is in the native runtime; experimental model
training remains a separate process requiring an available authorized private
training worker and independently evaluated checkpoint.
