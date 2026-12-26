"""Audit the unapproved, synthetic personal-conversation supplement; never import it."""
import json
from pathlib import Path
import unittest

from audit_corpus_splits import audit

ROOT = Path(__file__).parent

class PersonalStudyCandidate(unittest.TestCase):
    def test_review_only_and_split_boundaries(self):
        corpus = [json.loads(line) for line in (ROOT/'personal-study-candidate-20261226.jsonl').read_text(encoding='utf-8').splitlines()]
        holdout = json.loads((ROOT/'personal-study-holdout-20261226.json').read_text(encoding='utf-8'))
        self.assertTrue(all(row['approved'] is False for row in corpus))
        report = audit({'echo': corpus}, holdout)
        self.assertFalse(any(report['duplicates'].values()), report['duplicates'])
        self.assertFalse(any(report['similarity_review_flags'].values()), report['similarity_review_flags'])
        self.assertEqual(report['roles']['echo']['train_dialogues'], 24)
        self.assertEqual(report['roles']['echo']['validation_dialogues'], 8)
        self.assertEqual(report['roles']['echo']['holdout_cases'], 12)
        self.assertGreater(report['roles']['echo']['train_assistant_words'], 1500)
        self.assertTrue(all(len(turn['content'].encode('utf-8'))<=410 for row in corpus for turn in row['messages'] if turn['role']=='assistant'))
        print(json.dumps(report, indent=2))

if __name__=='__main__':
    unittest.main()
