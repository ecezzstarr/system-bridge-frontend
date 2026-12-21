"""Offline pre-review of role JSONL versus reserved evaluation JSON; never approves/imports data."""
import argparse
import collections
import json
import re
import unicodedata
from pathlib import Path

ROLES = {"echo", "eight", "river"}
WORDS = re.compile(r"\w+", re.UNICODE)


def words(text):
    if not isinstance(text, str) or not text.strip():
        raise ValueError("Expected a nonempty text field.")
    return tuple(WORDS.findall(unicodedata.normalize("NFKC", text).casefold()))


def shingles(tokens):
    return set(zip(tokens, tokens[1:], tokens[2:]))


def audit(corpora, evaluation):
    train, validation, holdout = set(), set(), set()
    train_entries, reserved = [], []
    counts = collections.defaultdict(collections.Counter)
    owners, eval_ids = {}, set()
    source_collisions = 0
    for claimed_role, rows in corpora.items():
        if claimed_role not in ROLES or not rows:
            raise ValueError("Each corpus must have a known primary role and at least one dialogue.")
        for row in rows:
            role, split, source = row.get("flame"), row.get("split"), row.get("source_id")
            role = role.casefold() if isinstance(role, str) else None
            if role != claimed_role or split not in ("train", "validation") or not isinstance(source, str) or not source.strip():
                raise ValueError("A corpus row has an invalid role, split or source reference.")
            if type(row.get("approved")) is not bool:
                raise ValueError("Approval must be explicit, never inferred.")
            if source in owners:
                source_collisions += 1
            owners[source] = (role, split)
            counts[role][split + "_dialogues"] += 1
            counts[role]["approved_rows" if row["approved"] else "unapproved_rows"] += 1
            messages = row.get("messages")
            if not isinstance(messages, list) or len(messages) < 2 or len(messages) % 2:
                raise ValueError("A dialogue must alternate user and assistant turns.")
            for idx, message in enumerate(messages):
                if not isinstance(message, dict) or message.get("role") != ("assistant" if idx % 2 else "user"):
                    raise ValueError("A dialogue contains an invalid turn.")
                tokens = words(message.get("content"))
                if idx % 2:
                    counts[role][split + "_assistant_words"] += len(tokens)
                    if len(message["content"].encode("utf-8")) > 480:
                        raise ValueError("Assistant turn exceeds the current workshop byte limit.")
                else:
                    # Generic follow-ups are common; always check full entry
                    # prompts, and only check meaningful-length later turns.
                    if idx and len(tokens) < 5:
                        continue
                    (train if split == "train" else validation).add(tokens)
                    if idx == 0:
                        (train_entries if split == "train" else reserved).append((split, tokens))
        if not counts[claimed_role]["train_dialogues"] or not counts[claimed_role]["validation_dialogues"]:
            raise ValueError("Keep both training and validation dialogues for each candidate.")
    for row in evaluation:
        role, ident = row.get("flame"), row.get("id")
        if role not in ROLES or not isinstance(ident, str) or not ident.strip() or ident in eval_ids or ident in owners:
            raise ValueError("Reserved prompts must have a valid, independent id and role.")
        if row.get("approved") is True or row.get("split") in ("train", "validation"):
            raise ValueError("Reserved evaluation is not an import or validation split.")
        eval_ids.add(ident)
        tokens = words(row.get("prompt"))
        holdout.add(tokens)
        counts[role]["holdout_cases"] += 1
        reserved.append(("holdout", tokens))
    similar = collections.Counter()
    trained = {prompt: shingles(prompt) for _, prompt in train_entries if len(prompt) >= 8}
    for split, prompt in reserved:
        if len(prompt) < 8 or prompt in train:
            continue
        candidate = shingles(prompt)
        if any(len(candidate & entry) / len(candidate | entry) >= .65 for entry in trained.values()):
            similar[split] += 1
    return {
        "roles": {name: dict(value) for name, value in sorted(counts.items())},
        "duplicates": {
            "training_validation_prompts": len(train & validation),
            "training_holdout_prompts": len(train & holdout),
            "validation_holdout_prompts": len(validation & holdout),
            "reused_corpus_source_ids": source_collisions,
        },
        "similarity_review_flags": dict(similar),
        "approval": "Not assessed. No model, content authorization or release was evaluated.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--echo", type=Path, required=True)
    parser.add_argument("--eight", type=Path, required=True)
    parser.add_argument("--river", type=Path, required=True)
    parser.add_argument("--evaluation", type=Path, required=True)
    args = parser.parse_args()
    try:
        corpora = {
            role: [json.loads(line) for line in getattr(args, role).read_text(encoding="utf-8").splitlines() if line.strip()]
            for role in ROLES
        }
        evaluation = json.loads(args.evaluation.read_text(encoding="utf-8"))
        if not isinstance(evaluation, list) or not evaluation:
            raise ValueError("Evaluation file must contain reserved prompts.")
        report = audit(corpora, evaluation)
    except (OSError, ValueError, TypeError, AttributeError):
        parser.exit(2, "Corpus files are unavailable, malformed, or violate split/role requirements. No content was printed.\n")
    print(json.dumps(report, indent=2))
    return int(any(report["duplicates"].values()))


if __name__ == "__main__":
    raise SystemExit(main())
