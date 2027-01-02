"""Atualiza os planos de multiplicidade sem modificar o catálogo do simulador."""

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import re
import subprocess
import tarfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
PLANS = ROOT / "docs/planos"
OEC_URL = "https://raw.githubusercontent.com/OpenExoplanetCatalogue/oec_gzip/master/systems.xml.gz"
NASA_URL = (
    "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?"
    "query=select+hostname,sy_snum,ra,dec+from+ps+where+default_flag=1+and+sy_snum%3E1&format=json"
)
FILES = {
    "duplos-e-trinos-a-configurar.md": (
        "Sistemas duplos e trinos a configurar",
        ["Duplos", "Trinos"],
    ),
    "quadruplos-e-superiores-a-configurar.md": (
        "Sistemas quádruplos e superiores a configurar",
        ["Quádruplos e superiores"],
    ),
    "multiplicidade-a-investigar.md": (
        "Multiplicidade a investigar",
        ["Indícios ou divergências", "Sem contagem"],
    ),
}
CATEGORIES = {
    1: "Sem companheira registrada",
    2: "Duplos",
    3: "Trinos",
    4: "Quádruplos e superiores",
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def download(url):
    return subprocess.check_output(["curl", "-fsSL", "--max-time", "120", url])


def identifier(name):
    # Preserva sinais de declinação e letras de componentes.
    return re.sub(r"^(kepler|toi|ph)-(?=\d)", r"\1", "".join(name.casefold().split()))


def angle_degrees(value):
    first, minutes, seconds = map(float, value.split())
    return math.copysign(abs(first) + minutes / 60 + seconds / 3600, first)


def oec_records(compressed):
    root = ET.fromstring(gzip.decompress(compressed))
    if root.tag != "systems" or not root.findall("system"):
        raise ValueError("Catálogo OEC vazio ou inválido")
    for system in root:
        count = len(system.findall(".//star"))
        # Uma única estrela descrita no XML não exclui outras companheiras.
        if count < 2:
            continue
        names = [
            node.text
            for tag in ("name", ".//star/name", ".//binary/name")
            for node in system.findall(tag)
            if node.text
        ]
        ra = system.findtext("rightascension")
        dec = system.findtext("declination")
        if names and ra and dec:
            yield names, count, 15 * angle_degrees(ra), angle_degrees(dec)


def nasa_records(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Exportação NASA vazia ou inválida")
    for row in rows:
        if row["sy_snum"] and row["ra"] is not None and row["dec"] is not None:
            yield [row["hostname"]], row["sy_snum"], row["ra"], row["dec"]


def same_position(star, ra, dec):
    # A janela só valida a identidade após coincidência de nome. Não prova vínculo.
    # As coordenadas HYG arredondadas a 0,01 pc exigem tolerância adicional.
    x, y, z = star["equatorial_pc"]
    distance = math.hypot(x, y, z)
    if not distance:
        return False
    longitude, latitude = math.radians(ra), math.radians(dec)
    direction = (
        math.cos(latitude) * math.cos(longitude),
        math.cos(latitude) * math.sin(longitude),
        math.sin(latitude),
    )
    tolerance = math.radians(2 / 60)
    if star["id"].startswith("hyg-"):
        tolerance += 0.009 / distance
    return math.dist((x / distance, y / distance, z / distance), direction) <= tolerance


def crossmatch(stars, records):
    by_name = name_index(stars)
    matches = defaultdict(set)
    for aliases, count, ra, dec in records:
        for name in set().union(*(by_name[identifier(alias)] for alias in aliases)):
            if same_position(stars[name], ra, dec):
                matches[name].add(count)
    if not matches:
        raise ValueError("Nenhuma identificação válida na fonte externa")
    return {name: sorted(values) for name, values in sorted(matches.items())}


def classify_system(local, external, reviewed):
    if reviewed:
        return CATEGORIES[reviewed]
    if len(local) > 1 or any(n > 1 and n not in local for n in external):
        return "Indícios ou divergências"
    if not local:
        return "Sem contagem"
    return CATEGORIES[min(4, next(iter(local)))]


CACHE = ROOT / "artifacts/multiplicidade"
SOURCES = {
    "nasa2": "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=select+hostname,sy_snum,gaia_dr3_id,ra,dec+from+ps+where+default_flag=1&format=json",
    "hyg": "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv",
    "msc26": "http://www.ctio.noirlab.edu/~atokovin/stars/newmsc-20260619.tar.gz",
    "gaia.gz": "https://cdn.gea.esac.esa.int/Gaia/gdr3/Non-single_stars/nss_two_body_orbit/NssTwoBodyOrbit_1.csv.gz",
}


def cached_file(name, url, cache):
    path = cache / name
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".part")
        subprocess.run(
            ["curl", "-fsSL", "--max-time", "360", "-o", str(temporary), url],
            check=True,
        )
        temporary.replace(path)
    return path


def name_index(stars):
    index = defaultdict(set)
    for name, star in stars.items():
        for alias in [name, *star.get("aliases", [])]:
            index[identifier(alias)].add(name)
    return index


def nasa_hosts(stars, rows):
    index = name_index(stars)
    hosts = defaultdict(set)
    gaia = defaultdict(set)
    for row in rows:
        for name in index.get(identifier(row["hostname"]), ()):
            if (
                row["ra"] is None
                or row["dec"] is None
                or not same_position(stars[name], row["ra"], row["dec"])
            ):
                continue
            if row["sy_snum"]:
                hosts[name].add(row["sy_snum"])
            match = re.fullmatch(r"Gaia DR3 (\d+)", row["gaia_dr3_id"] or "")
            if match:
                gaia[match[1]].add(name)
    if not hosts or not gaia:
        raise ValueError("Sem hospedeiras ou identificadores Gaia válidos")
    return hosts, gaia


def msc_matches(stars, hyg_path, msc_path):
    index = name_index(stars)
    with hyg_path.open(encoding="utf-8") as source:
        for row in csv.DictReader(source):
            name = row["proper"]
            if name in stars and stars[name]["id"].startswith("hyg-") and row["hip"]:
                index[identifier("HIP" + row["hip"])].add(name)

    matches = defaultdict(list)
    with tarfile.open(msc_path, "r:gz") as archive:
        # O MSC registra a contagem do sistema na linha principal do código WDS.
        rows = list(
            csv.reader(
                io.TextIOWrapper(archive.extractfile("comp.tsv"), encoding="latin1"),
                delimiter="|",
            )
        )
        # comp.tsv inclui vizinhas ópticas. Exigir o componente na hierarquia física.
        components = defaultdict(set)
        for pair in csv.reader(
            io.TextIOWrapper(archive.extractfile("sys.tsv"), encoding="latin1"),
            delimiter="|",
        ):
            for label in pair[1:3]:
                components[pair[0]].update(re.findall("[A-Z]", label))
    systems = {
        row[0]: (int(row[19]), int(row[20]))
        for row in rows
        if row[20] in ("2", "3", "4", "5") and int(row[19]) >= 3
    }
    for row in rows:
        if row[0] not in systems or (
            row[20] == "0" and row[8].strip()[:1] not in components[row[0]]
        ):
            continue
        aliases = [item.strip().replace("_", " ") for item in row[21].split(",")]
        for prefix, number in zip(("HIP", "HD"), row[11:13]):
            if number.strip().isdigit() and int(number):
                aliases.append(prefix + number.strip())
        for name in set().union(
            *(index.get(identifier(alias), set()) for alias in aliases)
        ):
            if same_position(stars[name], float(row[1]), float(row[2])):
                count, grade = systems[row[0]]
                record = {"wds": row[0], "n": count, "grau": grade}
                if record not in matches[name]:
                    matches[name].append(record)
    if not matches:
        raise ValueError("MSC sem correspondências")
    return matches


def gaia_orbits(path, gaia):
    matches = defaultdict(list)
    with gzip.open(path, "rt") as source:
        lines = (line for line in source if not line.startswith("#"))
        if not next(lines).startswith("solution_id,source_id,nss_solution_type,"):
            raise ValueError("Cabeçalho inesperado no Gaia DR3")
        for line in lines:
            # Os três primeiros campos são escalares. Evita analisar centenas de colunas por órbita.
            _, source_id, kind, _ = line.split(",", 3)
            for name in gaia.get(source_id, ()):
                matches[name].append([source_id, kind.strip('"')])
    return matches


def tap_query(service, ids):
    numbers = ",".join(ids)
    if service == "simbad":
        endpoint = "https://simbad.cds.unistra.fr/simbad/sim-tap/sync"
        labels = ",".join(f"'Gaia DR3 {number}'" for number in ids)
        sql = f"SELECT i.id AS designation,b.otype AS kind FROM ident AS i JOIN basic AS b ON b.oid=i.oidref WHERE i.id IN ({labels})"
    else:
        endpoint = "https://tapvizier.cds.unistra.fr/TAPVizieR/tap/sync"
        sql = f'SELECT Source1,Source2,R FROM "J/MNRAS/506/2269/catalog" WHERE Source1 IN ({numbers}) OR Source2 IN ({numbers})'
    return (
        endpoint
        + "?"
        + urlencode(
            {"request": "doQuery", "lang": "ADQL", "format": "csv", "query": sql}
        )
    )


def tap_matches(service, source, gaia):
    reader = csv.reader(source)
    header = [column.lower() for column in next(reader, [])]
    expected = (
        ["designation", "kind"] if service == "simbad" else ["source1", "source2", "r"]
    )
    if header != expected:
        raise ValueError(f"Colunas esperadas para {service}: {expected}")
    for row in reader:
        if service == "simbad":
            label, kind = row
            source_id = label.removeprefix("Gaia DR3 ")
            if kind.strip() in {"**", "SB*", "EB*", "Ell", "Sy*"}:
                for name in gaia.get(source_id, ()):
                    yield name, [source_id, kind.strip()]
        else:
            first, second, chance = row
            # R é um indicador de alinhamento casual, não uma contagem estelar.
            if 0 <= float(chance) < 0.01:
                for key, other in ((first, second), (second, first)):
                    for name in gaia.get(key, ()):
                        yield name, [key, other, float(chance)]


def query_batches(service, gaia, cache):
    matches = defaultdict(list)
    ids = sorted(gaia)
    for offset in range(0, len(ids), 100):
        url = tap_query(service, ids[offset : offset + 100])
        key = hashlib.sha256(url.encode()).hexdigest()
        path = cache / f"{service}-{key}.csv"
        if path.exists():
            content = path.read_text()
        else:
            content = download(url).decode("utf-8-sig")
        for name, evidence in tap_matches(service, io.StringIO(content), gaia):
            if evidence not in matches[name]:
                matches[name].append(evidence)
        if not path.exists():
            temporary = path.with_suffix(".part")
            temporary.write_text(content)
            temporary.replace(path)
        print(service, min(offset + 100, len(ids)), "/", len(ids), flush=True)
    return matches


def survey(stars, cache, services, previous):
    files = {key: cached_file(key, url, cache) for key, url in SOURCES.items()}
    hosts, gaia = nasa_hosts(stars, read_json(files["nasa2"]))
    # Armazena explicitamente os alvos para não presumir contagem 1 em futuras inclusões.
    result = {
        "hospedeiras": len(hosts),
        "unicos": sorted(
            name
            for name, values in hosts.items()
            if values == {1} and not stars[name]["id"].startswith("nasa-")
        ),
        "nasa": {
            name: sorted(values) for name, values in hosts.items() if values != {1}
        },
        "msc": msc_matches(stars, files["hyg"], files["msc26"]),
        "gaia": gaia_orbits(files["gaia.gz"], gaia),
        "identificados": len(set().union(*gaia.values())),
    }
    failed = []
    for service, option in services.items():
        if service in previous:
            result[service] = previous[service]
        if not option:
            continue
        try:
            if option == "online":
                result[service] = query_batches(service, gaia, cache)
            else:
                records = defaultdict(list)
                with Path(option).open(encoding="utf-8-sig") as source:
                    for name, record in tap_matches(service, source, gaia):
                        records[name].append(record)
                result[service] = records
        except (OSError, ValueError, subprocess.CalledProcessError) as error:
            failed.append(service)
            print(f"{service} pendente: {str(error)[:120]}")
    return result, failed


def survey_category(group, category, survey, local, manual):
    published = {n for name in group for n in survey["nasa"].get(name, [])}
    hierarchies = [row for name in group for row in survey["msc"].get(name, [])]
    published.update(row["n"] for row in hierarchies if row["grau"] >= 3)
    if len(published) > 1:
        return "Indícios ou divergências"
    if published:
        count = next(iter(published))
        if local and (local != {count} or category == "Indícios ou divergências"):
            return "Indícios ou divergências"
        return CATEGORIES[min(count, 4)]
    if manual:
        return category
    if category in ("Sem contagem", CATEGORIES[1]):
        if hierarchies or any(
            name in survey.get(key, {})
            for name in group
            for key in ("gaia", "simbad", "elbadry")
        ):
            return "Indícios ou divergências"
        if any(name in survey["unicos"] for name in group):
            return CATEGORIES[1]
    return category


def audit(catalog, review, evidence, details=False, extra=None):
    stars = {star["name"]: star for star in catalog["stars"]}
    if len(stars) != len(catalog["stars"]):
        raise ValueError("Existem nomes repetidos no catálogo")
    configured = {system["star_id"] for system in catalog["multiple_systems"]}

    counts = defaultdict(set)
    for host in catalog["planetary_systems"]:
        for planet in host["planets"]:
            count = planet.get("source_parameters", {}).get("sy_snum")
            if count:
                counts[host["star_id"]].add(count)

    decisions = {}
    for count, key in enumerate(("unicos", "duplos", "trinos", "superiores"), 1):
        for name in review.get(key, []):
            if name in decisions or name not in stars:
                raise ValueError(f"Revisão duplicada ou desconhecida: {name}")
            decisions[name] = count

    centauri_ids = {
        star["id"] for star in catalog["alpha_centauri"]["components"].values()
    }
    configured.update(centauri_ids)
    groups = list(review["grupos"])
    if centauri_ids:
        groups.append(
            [name for name, star in stars.items() if star["id"] in centauri_ids]
        )
    grouped = [name for group in groups for name in group]
    if len(grouped) != len(set(grouped)) or set(grouped) - stars.keys():
        raise ValueError("Componente repetida ou desconhecida nos grupos")
    groups += [
        [name] for name in sorted(stars.keys() - set(grouped), key=natural_order)
    ]
    result = {}
    for group in groups:
        ids = {stars[name]["id"] for name in group}
        label = " / ".join(group)
        local = set().union(*(counts[key] for key in ids))
        external = {
            n
            for name in group
            for source in evidence.values()
            for n in source.get(name, [])
        }
        manual = {decisions[name] for name in group if name in decisions}
        if len(manual) > 1:
            raise ValueError(f"Revisões incompatíveis: {label}")
        if configured & ids:
            result[label] = "Configurado"
        else:
            result[label] = classify_system(local, external, next(iter(manual), None))
            if extra:
                result[label] = survey_category(
                    group, result[label], extra, local, manual
                )
        if details and result[label] == "Indícios ou divergências":
            sources = {
                key: sorted({n for name in group for n in source.get(name, [])})
                for key, source in evidence.items()
            }
            if extra:
                for key in ("msc", "gaia", "simbad", "elbadry", "nasa"):
                    sources[key + " (consulta)"] = [
                        item
                        for name in group
                        for item in extra.get(key, {}).get(name, [])
                    ]
            print(
                label,
                "local",
                sorted(local),
                *[f"{key} {values}" for key, values in sources.items()],
            )
    return result


def natural_order(name):
    return [
        int(part) if part.isdigit() else part.casefold()
        for part in re.split(r"(\d+)", name)
    ]


def read_checked(path, result):
    previous = path.read_text(encoding="utf-8") if path.exists() else ""
    checked = set()
    for line in previous.splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        match = re.fullmatch(r"- \[([ xX])\] (.+)", line)
        if not match or match[2] not in result:
            raise ValueError(
                f"Revise a entrada em {path.name} antes de atualizar: {line}"
            )
        if match[1].lower() == "x":
            checked.add(match[2])
    return checked


def render_plan(title, sections, result, checked):
    lines = ["# " + title]
    for section in sections:
        names = [name for name, category in result.items() if category == section]
        if len(sections) > 1:
            lines.extend(["", "## " + section])
        if names:
            lines.append("")
        for name in sorted(names, key=natural_order):
            lines.append(("- [x] " if name in checked else "- [ ] ") + name)
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--oec", metavar="XML.GZ", help="arquivo local ou 'online' para baixar o OEC"
    )
    parser.add_argument(
        "--nasa", metavar="JSON", help="arquivo local ou 'online' para consultar a NASA"
    )
    parser.add_argument(
        "--verificar", action="store_true", help="confere os arquivos sem gravar"
    )
    parser.add_argument(
        "--detalhar", action="store_true", help="mostra contagens divergentes por fonte"
    )
    parser.add_argument(
        "--ampliar", action="store_true", help="cruza NASA, HYG, MSC e Gaia DR3"
    )
    parser.add_argument(
        "--cache", type=Path, default=CACHE, help="diretório dos catálogos e lotes"
    )
    for service in ("simbad", "elbadry"):
        parser.add_argument(
            "--" + service,
            metavar="CSV",
            help="arquivo CSV local ou 'online' para consultar em lotes",
        )
    args = parser.parse_args()
    catalog = read_json(DATA / "star_catalog.json")
    review = read_json(DATA / "multiplicidade-revisada.json")
    snapshot = DATA / "multiplicidade-externa.json"
    evidence = (
        read_json(snapshot) if snapshot.exists() or not (args.oec and args.nasa) else {}
    )
    stars = {star["name"]: star for star in catalog["stars"]}
    if args.oec:
        raw = download(OEC_URL) if args.oec == "online" else Path(args.oec).read_bytes()
        evidence["oec"] = crossmatch(stars, oec_records(raw))
    if args.nasa:
        rows = (
            json.loads(download(NASA_URL))
            if args.nasa == "online"
            else read_json(Path(args.nasa))
        )
        matches = crossmatch(stars, nasa_records(rows))
        evidence["nasa"] = {
            name: values for name, values in matches.items() if max(values) > 1
        }
    extra_path = DATA / "multiplicidade-cruzamentos.json"
    extra = read_json(extra_path) if extra_path.exists() else {}
    failed = []
    if args.ampliar or args.simbad or args.elbadry:
        extra, failed = survey(
            stars, args.cache, {"simbad": args.simbad, "elbadry": args.elbadry}, extra
        )
    if extra:
        print(
            "NASA",
            extra["hospedeiras"],
            "IDs Gaia",
            extra["identificados"],
        )
        for key in ("msc", "gaia", "simbad", "elbadry"):
            if key in extra:
                print(key, len(extra[key]))
    result = audit(catalog, review, evidence, args.detalhar, extra)
    # Uma investigação concluída não significa que o sistema já foi migrado.
    migrations = set()
    investigations = set()
    outputs = {}
    for filename, (_, sections) in FILES.items():
        checks = migrations if sections[0] in CATEGORIES.values() else investigations
        checks.update(read_checked(PLANS / filename, result))
    for filename, (title, sections) in FILES.items():
        checks = migrations if sections[0] in CATEGORIES.values() else investigations
        outputs[PLANS / filename] = render_plan(title, sections, result, checks)
    if args.oec or args.nasa:
        outputs[snapshot] = json.dumps(evidence, ensure_ascii=False, indent=2) + "\n"
    if extra:
        outputs[extra_path] = (
            json.dumps(extra, ensure_ascii=False, sort_keys=True, indent=2) + "\n"
        )
    for category, count in sorted(Counter(result.values()).items()):
        print(f"{category}: {count}")
    changed = False
    for path, content in outputs.items():
        if path.exists() and path.read_text(encoding="utf-8") == content:
            continue
        changed = True
        print(path.relative_to(ROOT))
        if not args.verificar:
            temporary = path.with_suffix(path.suffix + ".tmp")
            temporary.write_text(content, encoding="utf-8")
            temporary.replace(path)
    return 2 if failed else int(changed and args.verificar)


if __name__ == "__main__":
    raise SystemExit(main())
