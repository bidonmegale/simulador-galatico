"""Regressões da skill local. Execute na raiz com python3 -IB tools/testar-consultas-graphify.py."""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
READER = ROOT / "tools/consultar-grafo.py"
MEASURE = "--tokens" in sys.argv
if MEASURE:
    sys.argv.remove("--tokens")
    import tiktoken

    ENCODING = tiktoken.get_encoding("o200k_base")


def query(*args, cwd=ROOT, success=True):
    # Uma configuração de logging do usuário não deve transformar consultas em escritas.
    result = subprocess.run(
        [sys.executable, "-IB", str(READER), *args],
        cwd=cwd,
        env={**os.environ, "GRAPHIFY_QUERY_LOG": str(cwd / "graphify-out/leitura.log")},
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if (result.returncode == 0) != success:
        raise AssertionError(
            (args, result.returncode, result.stderr[:300], result.stdout[:300])
        )
    return result.stdout if success else result.stderr


def snapshot(root):
    return {
        p.relative_to(root): (p.stat().st_size, p.stat().st_mtime_ns)
        for p in root.rglob("*")
    }


def locations(text):
    # A saída pode ter vários níveis de funções aninhadas para a mesma linha.
    return set(re.findall(r"^\s*(\S+?:\d+)\s+", text, re.MULTILINE))


class ProjectTest(unittest.TestCase):
    def test_guide(self):
        skill = ROOT / ".agents/skills/graphify"
        guide = (skill / "SKILL.md").read_text(encoding="utf-8")
        self.assertLessEqual(len(guide.splitlines()), 150)
        self.assertIn("tools/consultar-grafo.py", guide)
        for reference in re.findall(r"\]\((references/[^)]+)\)", guide):
            self.assertTrue((skill / reference).is_file(), reference)
        if MEASURE:
            print(
                f"SKILL.md: {len(ENCODING.encode_ordinary(guide))} tokens (o200k_base)"
            )

    def test_stellar_question(self):
        choices = query("find", "star stellar")
        self.assertIn("src/domain/stars/model.js:", choices)
        self.assertNotIn("start()", choices)
        self.assertLessEqual(len(locations(choices)), 5)
        outline = query("outline", "src/domain/stars/model.js")
        for symbol in (
            "stellarValues",
            "luminositySolar",
            "irradiance",
            "breakupDays",
            "predictStar",
            "predictExperiment",
        ):
            self.assertIn(symbol + "()", outline)
        location = re.search(r"(\S+:\d+)  stellarValues\(\)", outline)
        self.assertIsNotNone(location)
        snippet = query("read", location[1], "--limit", "10")
        self.assertIn("solarTemperatureK", snippet)
        self.assertIn("rotation_period_days", snippet)

    def test_navigation(self):
        self.assertNotIn(
            "src/ui/app/", query("outline", "src/application/simulation.js")
        )
        self.assertIn("static/index.html:", query("def", "runGameScripts"))
        self.assertIn("shader-impact-plume.js:", query("def", "plumeDensity"))
        self.assertIn(
            "integration.js:", query("importers", "src/core/physics/gravity.js")
        )
        self.assertIn(
            "accelerationsFor()", query("callees", "integrate", "--limit", "100")
        )
        self.assertIn(
            "integrate() -> accelerationsFor()",
            query("chain", "integrate", "accelerationsFor"),
        )

    def test_all_sites_compared_to_original(self):
        # Capturar a saída bruta só no processo de teste. Não imprimir os workers.
        with tempfile.TemporaryDirectory() as home:
            for symbol in (
                "accelerationsFor",
                "totalEnergy",
                "degreesToRadians",
                "getPlanetRenderer",
            ):
                with self.subTest(symbol=symbol):
                    raw = subprocess.run(
                        ["graphify", "callers", symbol],
                        cwd=ROOT,
                        env={
                            **os.environ,
                            "HOME": home,
                            "PYTHONDONTWRITEBYTECODE": "1",
                        },
                        capture_output=True,
                        text=True,
                        timeout=30,
                        check=True,
                    ).stdout
                    expected = {
                        loc
                        for loc in locations(raw)
                        if not re.match(r"static/[^/]+\.js:", loc)
                    }
                    self.assertTrue(expected)
                    compact = query("callers", symbol, "--limit", "100")
                    self.assertEqual(locations(compact), expected)
                    self.assertNotIn("--offset", compact)
                    self.assertLess(len(compact.encode()), len(raw.encode()))
                    if MEASURE:
                        sizes = [
                            len(ENCODING.encode_ordinary(text))
                            for text in (raw, compact)
                        ]
                        print(
                            f"{symbol}: {len(expected)} locais, {sizes[0]} → {sizes[1]} tokens (o200k_base)"
                        )

    def test_missing_test_edges(self):
        calls = query("callers", "accelerationsFor")
        tests = query("tests", "accelerationsFor")
        self.assertEqual(len(locations(calls)), 8)
        self.assertEqual(len(locations(tests)), 3)
        self.assertTrue(locations(tests).issubset(locations(calls)))
        self.assertIn("[texto, verificar]", tests)
        self.assertFalse(any("static/" in line for line in calls.splitlines()))

    def test_advanced_read_only(self):
        before = snapshot(ROOT / "graphify-out")
        for args in [
            ("query", "stellar", "--dfs"),
            ("explain", "accelerationsFor"),
            ("path", "integrate", "accelerationsFor"),
        ]:
            with self.subTest(command=args[0]):
                text = query(*args, "--budget", "100")
                self.assertLessEqual(len(text), 300)
                self.assertRegex(text, r"(?:stellar|[aA]ccelerationsFor)")
        self.assertEqual(before, snapshot(ROOT / "graphify-out"))


class FixtureTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        shutil.copy2(ROOT / ".graphifyignore", self.root)
        self.write(
            "src/a.js",
            "function probe() {}\nfunction run() {\n  probe();\n  probe();\n}\n",
        )
        self.write("src/other/a.js", "function shadow() {}\n")
        self.write("src/top.js", "function entry() { run(); } // " + "b" * 2000 + "\n")
        self.write("src/stub.js", "function shadow() {}\n")
        self.write("static/index.html", "<script>probe();</script>\n")
        self.write("tests/check.cjs", "probe(); probe();" + "a" * 2000 + "\n")
        for name in [
            "index.html",
            "static/worker.js",
            "dist/app.js",
            "node_modules/a/lib.js",
            "static/vendor/a.js",
            "static/assets/a.js",
            "artifacts/a.js",
        ]:
            self.write(name, "probe();" + "x" * 2000 + "\n")

        symbols = [
            ("probe", "src/a.js", 1),
            ("run", "src/a.js", 2),
            ("entry", "src/top.js", 1),
            ("shadow", "src/other/a.js", 1),
            ("shadow", "src/stub.js", 1),
            ("generated", "static/worker.js", 1),
        ]
        nodes = [
            {
                "id": str(index),
                "label": f"{name}()",
                "file_type": "code",
                "source_file": path,
                "source_location": f"L{line}",
            }
            for index, (name, path, line) in enumerate(symbols)
        ]
        edges = [
            {
                "source": "1",
                "target": "0",
                "relation": "calls",
                "source_file": "src/a.js",
                "source_location": "L3",
                "also_seen": [
                    {"source_location": "L4"},
                    {"source_file": "static/worker.js", "source_location": "L1"},
                ],
            },
            {
                "source": "2",
                "target": "1",
                "relation": "indirect_call",
                "source_file": "src/top.js",
                "source_location": "L1",
            },
            {
                "source": "5",
                "target": "0",
                "relation": "calls",
                "source_file": "static/worker.js",
                "source_location": "L1",
            },
        ]
        self.write(
            "graphify-out/graph.json", json.dumps({"nodes": nodes, "edges": edges})
        )
        self.before = snapshot(self.root)

    def tearDown(self):
        self.assertEqual(self.before, snapshot(self.root))

    def write(self, name, text):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf-8")

    def test_paging_and_filters(self):
        first = query("callers", "probe", "--limit", "2", cwd=self.root)
        self.assertIn("--offset 2", first)
        second = query("callers", "probe", "--offset", "2", cwd=self.root)
        self.assertEqual(locations(first), {"src/a.js:3", "src/a.js:4"})
        self.assertEqual(
            locations(second), {"static/index.html:1", "tests/check.cjs:1"}
        )
        self.assertEqual(second.count("tests/check.cjs"), 1)
        expanded = query("callers", "probe", "--depth", "2", cwd=self.root)
        self.assertIn("src/top.js:1", expanded)
        self.assertIn("[verificar relação]", expanded)
        self.assertNotIn("generated", query("find", "generated", cwd=self.root))

    def test_ambiguity_and_excerpt(self):
        error = query("callers", "shadow", cwd=self.root, success=False)
        self.assertIn("ambiguous", error)
        self.assertIn("src/stub.js:1", error)
        scoped = query("def", "src/other/a.js:shadow", cwd=self.root)
        self.assertEqual(locations(scoped), {"src/other/a.js:1"})
        snippet = query("read", "src/a.js:2", "--limit", "2", cwd=self.root)
        self.assertEqual(snippet.splitlines(), ["2  function run() {", "3    probe();"])
        long_line = query("read", "src/top.js:1", "--width", "40", cwd=self.root)
        self.assertEqual(len(long_line.strip()), 40)
        self.assertTrue(long_line.strip().endswith("…"))
        for name in ["static/worker.js:1", "../outside:1", "src/a.js:0"]:
            self.assertTrue(query("read", name, cwd=self.root, success=False))

    def test_missing_index(self):
        with tempfile.TemporaryDirectory() as empty:
            folder = Path(empty)
            message = query("def", "probe", cwd=folder, success=False)
            self.assertIn("Índice ausente", message)
            self.assertEqual(snapshot(folder), {})


if __name__ == "__main__":
    unittest.main()
