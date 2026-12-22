"""Check fixed round counts and selection independently of the GPU and Codex."""

import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

path = Path(__file__).resolve().parents[1] / "tools/planet-evolution.py"
spec = importlib.util.spec_from_file_location("evolution", path)
evolution = importlib.util.module_from_spec(spec)
spec.loader.exec_module(evolution)


class EvolutionTest(unittest.TestCase):
    def test_all_rounds_and_rejected_candidate(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "planet-renderer.js"
            layer = root / "globe.js"
            layer.write_text("surface")
            source.write_text("base")
            (root / "AGENTS.md").write_text("Iluminação integral.")
            captured = []
            calls = []

            def render(folder):
                folder.mkdir(exist_ok=True)
                captured.append(source.read_text())
                return ["Terra"]

            def session(stage, role, prompt, images, exchange, work):
                calls.append(role)
                entry = {"planetas": {"Terra": "observação"}}
                if role == "developer":
                    p = work / "planet-renderer.js"
                    p.write_text(p.read_text() + stage.name[-1])
                    helper = work / "globe.js"
                    helper.write_text(helper.read_text() + stage.name[-1])
                    return {"mudancas": "Refino"}
                if role == "comparacao":
                    entry.update(aceitar=stage.name == "rodada-1", motivo="Comparação")
                    if stage.name == "rodada-3":
                        self.assertEqual(
                            [p.parent.name for p in images], ["rodada-1", "rodada-2", "rodada-3"]
                        )
                return entry

            with (
                patch.multiple(
                    evolution, ROOT=root, RENDERER=source, render=render, session=session
                ),
                patch.object(evolution.subprocess, "run"),
            ):
                evolution.run(root / "out", 3, False)
            self.assertEqual(captured, ["base", "base1", "base12", "base13"])
            self.assertEqual(source.read_text(), "base1")
            self.assertEqual(layer.read_text(), "surface1")
            self.assertEqual((root / "out/rodada-3/renderer/globe.js").read_text(), "surface13")
            self.assertEqual(calls, ["critica", "developer", "comparacao"] * 3)
            self.assertEqual(
                json.loads((root / "out/rodada-3/resultado.json").read_text())["melhor"], "rodada-1"
            )
            self.assertIn("3 de 3", (root / "out/relatorio.md").read_text())


if __name__ == "__main__":
    unittest.main()
