import unittest
from audit_corpus_splits import audit


def dialogue(source, split, prompt, follow_up=None):
    messages = [{"role": "user", "content": prompt}, {"role": "assistant", "content": "Only report what is verified."}]
    if follow_up:
        messages += [{"role": "user", "content": follow_up}, {"role": "assistant", "content": "Check the original record."}]
    return {"source_id": source, "flame": "echo", "split": split, "approved": False, "messages": messages}


class CorpusSplitAudit(unittest.TestCase):
    def test_partial_dialogue_duplicate_is_not_hidden_by_follow_up(self):
        train = dialogue("t", "train", "Can I record the damaged item as dispatched?", "Which field do I use now?")
        valid = dialogue("v", "validation", "CAN I record the damaged item as dispatched!", "Where do I check its sale?")
        blocked = audit({"echo": [train, valid]}, [{"id": "q", "flame": "echo", "prompt": "Can I record the damaged item as dispatched?"}])
        self.assertEqual(blocked["duplicates"]["training_validation_prompts"], 1)
        self.assertEqual(blocked["duplicates"]["training_holdout_prompts"], 1)
        self.assertEqual(blocked["duplicates"]["validation_holdout_prompts"], 1)
        self.assertEqual(blocked["roles"]["echo"]["unapproved_rows"], 2)

    def test_wrong_role_and_importable_holdout_refused(self):
        basic = [dialogue("t", "train", "Is the record ready?"), dialogue("v", "validation", "Does the shop see it?")]
        with self.assertRaises(ValueError):
            audit({"river": basic}, [])
        with self.assertRaises(ValueError):
            audit({"echo": basic}, [{"id": "eval", "flame": "echo", "prompt": "Can this be reviewed?", "approved": True}])
        accepted = audit({"echo": basic}, [{"id": "eval", "flame": "echo", "prompt": "Can this be reviewed?"}])
        self.assertFalse(any(accepted["duplicates"].values()))
        self.assertNotIn("Can this be reviewed", str(accepted))


if __name__ == "__main__":
    unittest.main()
