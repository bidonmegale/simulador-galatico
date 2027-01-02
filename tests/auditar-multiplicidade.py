"""Verificações offline da geração dos três planos."""

import gzip
import importlib.util
import tempfile
import unittest
from pathlib import Path

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "audit", root / "tools/auditar-multiplicidade.py"
)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


class MultiplicityTests(unittest.TestCase):
    def test_classification(self):
        classify = audit.classify_system
        self.assertEqual(classify(set(), set(), None), "Sem contagem")
        self.assertEqual(classify({1}, set(), None), "Sem companheira registrada")
        for local in ({1}, {3}, {1, 2}, set()):
            self.assertEqual(classify(local, {2}, None), "Indícios ou divergências")
        self.assertEqual(classify({2}, {3}, 3), "Trinos")
        self.assertEqual(classify({6}, set(), None), "Quádruplos e superiores")

    def test_sources(self):
        stars = {"A": {"id": "a", "aliases": ["Kepler-1"], "equatorial_pc": [0, 1, 0]}}
        xml = b"""<systems><system><name>Kepler 1</name>
        <rightascension>06 00 00</rightascension><declination>-00 00 01</declination>
        <binary><star/><star/></binary></system></systems>"""
        records = audit.oec_records(gzip.compress(xml))
        self.assertEqual(audit.crossmatch(stars, records), {"A": [2]})
        rows = [{"hostname": "A", "sy_snum": 3, "ra": 90, "dec": 0}]
        self.assertEqual(
            audit.crossmatch(stars, audit.nasa_records(rows * 2)), {"A": [3]}
        )
        rows[0]["ra"] = 180
        with self.assertRaises(ValueError):
            audit.crossmatch(stars, audit.nasa_records(rows))
        self.assertNotEqual(audit.identifier("BD-14"), audit.identifier("BD+14"))

    def test_checked_and_unknown_names(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "lista.md"
            path.write_text("- [x] A10\n- [ ] A2\n")
            result = {"A10": "Duplos", "A2": "Duplos"}
            checked = audit.read_checked(path, result)
            plan = audit.render_plan("Lista", ["Duplos"], result, checked)
            self.assertIn("- [ ] A2\n- [x] A10", plan)
            with self.assertRaises(ValueError):
                audit.read_checked(path, {})

    def test_catalog_coverage(self):
        catalog = audit.read_json(audit.DATA / "star_catalog.json")
        review = audit.read_json(audit.DATA / "multiplicidade-revisada.json")
        evidence = audit.read_json(audit.DATA / "multiplicidade-externa.json")
        result = audit.audit(catalog, review, evidence)
        names = [name for label in result for name in label.split(" / ")]
        self.assertCountEqual(names, [star["name"] for star in catalog["stars"]])
        self.assertEqual(result["Sirius"], "Configurado")
        self.assertEqual(result["GJ 667 C"], "Configurado")
        self.assertEqual(result["Gamma Cephei"], "Configurado")
        self.assertEqual(
            result["Rigil Kentaurus / Toliman / Proxima Centauri"], "Configurado"
        )
        self.assertIn("55 Cancri / 55 Cnc B", result)


if __name__ == "__main__":
    unittest.main()
