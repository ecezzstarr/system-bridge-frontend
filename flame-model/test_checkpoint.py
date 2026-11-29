"""Synthetic end-to-end training and trusted checkpoint continuation."""
import argparse
import hashlib
import tempfile
import unittest
from pathlib import Path
import torch
from flame_lm import train, load, FlameLM, loss, VOCAB


class CheckpointTests(unittest.TestCase):
    def test_fresh_tied_head_starts_with_unsaturated_byte_probabilities(self):
        torch.set_num_threads(2)
        for seed in (1,42,123):
            torch.manual_seed(seed)
            model=FlameLM(block=32,width=64,heads=4,layers=2)
            x=torch.randint(0,256,(2,32))
            y=torch.randint(0,256,(2,32))
            with torch.no_grad():
                logits=model(x)
                value=float(loss(model,x,y))
            self.assertTrue(torch.isfinite(logits).all())
            self.assertGreater(value,4.5)
            self.assertLess(value,7.0)
            self.assertIs(model.token.weight,model.out.weight)

    def test_loading_preserves_legacy_artifact_weights_and_logits(self):
        with tempfile.TemporaryDirectory() as folder:
            torch.manual_seed(42)
            model=FlameLM(block=32,width=32,heads=4,layers=1).eval()
            # Simulate pre-fix, unit-variance tied weights in an old artifact.
            with torch.no_grad(): model.token.weight.normal_(0,1)
            x=torch.randint(0,256,(1,16))
            with torch.no_grad(): expected=model(x)
            path=Path(folder)/'legacy.pt'
            torch.save({'format':'flame-lm-v0','config':model.config,'state':model.state_dict()},path)
            restored=load(path)
            with torch.no_grad(): actual=restored(x)
            self.assertTrue(torch.equal(expected,actual))
            self.assertIs(restored.token.weight,restored.out.weight)

    def test_continues_weights_with_parent_identity_without_overwriting(self):
        with tempfile.TemporaryDirectory() as folder:
            parent = Path(folder) / "parent.pt"
            child = Path(folder) / "child.pt"
            args = argparse.Namespace(corpus=Path(__file__).with_name("demo_corpus.jsonl"),
                output=parent, block=512, width=32, heads=4, layers=1, steps=1,
                batch=2, threads=2, seed=42, lr=0.001, device="cpu", initialize_from=None)
            train(args)
            digest = hashlib.sha256(parent.read_bytes()).hexdigest()
            args.output, args.initialize_from = child, parent
            args.width = 64  # Parent config must take precedence when continuing.
            train(args)
            artifact = torch.load(child, weights_only=True)
            self.assertEqual(artifact["config"]["width"], 32)
            self.assertEqual(artifact["metrics"]["parent_checkpoint_sha256"], digest)
            self.assertEqual(artifact["metrics"]["initialization"], "checkpoint_weights_fresh_optimizer")
            self.assertFalse(artifact["metrics"]["release_approved"])
            self.assertEqual(hashlib.sha256(parent.read_bytes()).hexdigest(), digest)
            self.assertEqual(load(child).config["width"], 32)
            with self.assertRaises(FileExistsError):
                train(args)


if __name__ == "__main__":
    unittest.main()
