import json
import tempfile
import time
import unittest
from pathlib import Path
from laptop_training import execute, handle, NoRedirect
from training_worker import Workshop

ACTOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

class OutboundTrainingTests(unittest.TestCase):
    def test_refusal_and_replay(self):
        with tempfile.TemporaryDirectory() as root:
            w = Workshop(root)
            for action in ('exec', 'install', '__proto__'):
                with self.assertRaises(ValueError):
                    execute(w, {'action': action, 'actor': ACTOR, 'command': 'anything'})
            job = {'id': ACTOR, 'lease': 'a' * 64, 'payload': {'action': 'deactivate', 'actor': ACTOR, 'confirmation': 'DEACTIVATE PILOT'}}
            first = handle(w, job)
            self.assertTrue(first['result']['success'])
            self.assertEqual(handle(w, job), first)
            with self.assertRaises(ValueError):
                handle(w, {**job, 'lease': 'b' * 64})
            with self.assertRaises(ValueError):
                NoRedirect().redirect_request(None, None, None, None, None, None)

    def test_three_reviewed_candidates_advance_serially_without_activation(self):
        with tempfile.TemporaryDirectory() as root:
            w = Workshop(root)
            snapshots = {}
            for flame in ('Eight', 'Echo', 'River'):
                rows = [dict(source_id=flame+'-synthetic-'+split, flame=flame.lower(), approved=True, split=split,
                             messages=[dict(role='user', content=f'{flame}: '+('Say hello.' if split=='train' else 'Greet a visitor?')),dict(role='assistant', content='Hello.')])
                        for split in ('train', 'validation')]
                snapshots[flame] = execute(w, {'action':'import','actor':ACTOR,'confirmation':'IMPORT REVIEWED CORPUS','corpus':'\n'.join(map(json.dumps, rows))})['sha']
            request = {'action':'train_cycle','actor':ACTOR,'steps':1,'snapshots':snapshots}
            with self.assertRaises(ValueError):
                execute(w, request)
            request['confirmation'] = 'APPROVE PRIVATE FLAME CANDIDATES'
            with self.assertRaises(ValueError):
                execute(w, {**request,'actor':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'})
            with self.assertRaises(ValueError):
                execute(w, {**request,'snapshots':dict.fromkeys(snapshots,snapshots['Echo'])})
            with self.assertRaises(ValueError):
                execute(w, {**request,'snapshots':{**snapshots,'Eight':snapshots['Echo'],'Echo':snapshots['Eight']}})
            execute(w, request)
            with self.assertRaises(ValueError):
                execute(w, request)
            for index, flame in enumerate(('Eight','Echo','River'),1):
                w.advance_cycle()
                current = w.status()
                self.assertEqual(len(current['runs']),index)
                ident = current['candidateCycle']['runs'][flame]
                self.assertEqual(w.record(ident)['corpus'],snapshots[flame])
                deadline=time.monotonic()+300
                while w.record(ident)['state'] in ('queued','training','evaluating') and time.monotonic()<deadline:
                    time.sleep(.1)
                record=w.record(ident)
                self.assertEqual(record['state'],'evaluated',record)
                self.assertEqual(w.report(ident)['checkpoint_sha256'],record['checkpoint'])
                self.assertIsNone(w.active()['current'])
            w.advance_cycle()
            w.advance_cycle()
            self.assertEqual(w.status()['candidateCycle']['state'],'evaluated')
            self.assertEqual(len(w.status()['runs']),3)
            self.assertFalse(w.status()['productionEnabled'])

    def test_synthetic_native_training_evaluation_pilot_and_rollback(self):
        with tempfile.TemporaryDirectory() as root:
            w = Workshop(root)
            rows = [dict(source_id='synthetic-'+split, approved=True, split=split,
                         messages=[dict(role='user', content='Say hello.' if split=='train' else 'How do you greet a visitor?'),dict(role='assistant', content='Hello.')])
                    for split in ('train', 'validation')]
            text = '\n'.join(json.dumps(row) for row in rows)
            with self.assertRaises(ValueError):
                w.import_corpus(text.replace('true', 'false'), ACTOR)
            corpus = w.import_corpus(text, ACTOR)
            hashes = []
            for index in range(2):
                run = w.start(corpus['sha'], 1, ACTOR, hashes[-1][0] if hashes else None)
                deadline = time.monotonic() + 240
                while w.record(run['id'])['state'] in ('queued', 'training', 'evaluating') and time.monotonic() < deadline:
                    time.sleep(.2)
                record = w.record(run['id'])
                self.assertEqual(record['state'], 'evaluated', record)
                self.assertEqual(w.report(run['id'])['checkpoint_sha256'], record['checkpoint'])
                hashes.append((run['id'], record['checkpoint']))
                w.activate(*hashes[-1], ACTOR)
            self.assertNotEqual(hashes[0][1], hashes[1][1])
            self.assertEqual(w.active()['previous']['checkpoint'], hashes[0][1])
            w.activate(*hashes[0], ACTOR)
            self.assertEqual(w.active()['current']['checkpoint'], hashes[0][1])
            answer = w.test([{'role': 'user', 'content': 'Say hello.'}])
            self.assertEqual(answer['checkpoint'], hashes[0][1])
            self.assertTrue(answer['experimental'])
            self.assertIsNone(w.deactivate(ACTOR)['current'])
            self.assertFalse(w.status()['productionEnabled'])
            print('Synthetic evidence:', json.dumps({'corpus':corpus['sha'], 'checkpoints':hashes, 'rollback':True, 'deactivated':True}))

if __name__ == '__main__':
    unittest.main()
