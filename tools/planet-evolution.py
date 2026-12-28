"""Run independent Codex sessions against reproducible EGL captures."""

import argparse
import fcntl
import json
from pathlib import Path
import subprocess
import time
from datetime import datetime
from tempfile import TemporaryDirectory
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
RENDERER = ROOT / "src/rendering/planets/planet-renderer.js"


def renderer_files(directory):
    return {file.name: file.read_bytes() for file in directory.glob("*.js")}


def copy_renderer(source, destination):
    """Snapshot or restore all the JavaScript parts of the renderer together."""
    files = renderer_files(source)
    if files.keys() != renderer_files(RENDERER.parent).keys():
        raise ValueError("A candidata deve preservar os arquivos do renderizador.")
    destination.mkdir(exist_ok=True)
    for name, content in files.items():
        target = destination / name
        if not target.exists() or content != target.read_bytes():
            target.write_bytes(content)


def save(path, data):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    tmp.replace(path)


def object_schema(properties):
    return dict(
        type="object", properties=properties, required=list(properties), additionalProperties=False
    )


def session(stage, role, prompt, images, exchange, work):
    request = dict(role=role, prompt=prompt, images=[str(p) for p in images], cwd=str(work))
    save(stage / f"{role}-pedido.json", request)
    response = stage / f"{role}.json"
    if exchange:
        while not response.is_file():
            time.sleep(1)
    else:
        with TemporaryDirectory() as tmp:
            output = Path(tmp) / "reply"
            names = json.loads((images[0].parent / "catalogo.json").read_text())
            string = {"type": "string"}
            fields = (
                {"mudancas": string}
                if role == "developer"
                else {"planetas": object_schema(dict.fromkeys(names, string))}
            )
            if role == "comparacao":
                fields.update(aceitar={"type": "boolean"}, motivo=string)
            schema = Path(tmp) / "schema.json"
            save(schema, object_schema(fields))
            cmd = [
                "codex",
                "exec",
                "--ephemeral",
                "--skip-git-repo-check",
                "-C",
                str(work),
                "-s",
                "workspace-write" if role == "developer" else "read-only",
                "--output-schema",
                str(schema),
                "-o",
                str(output),
            ]
            for image in images:
                cmd.extend(["-i", str(image)])
            subprocess.run([*cmd, "-"], input=prompt, text=True, check=True)
            save(response, json.loads(output.read_text()))
    return json.loads(response.read_text())


def render(directory):
    subprocess.run(["node", "tools/browser-sources.cjs"], cwd=ROOT, check=True)
    subprocess.run(["python3", "tools/render-planet-catalog.py", directory], cwd=ROOT, check=True)
    return json.loads((directory / "catalogo.json").read_text())


def complete(review, names):
    if set(review["planetas"]) != set(names) or not all(
        isinstance(v, str) and v.strip() for v in review["planetas"].values()
    ):
        raise ValueError("O parecer precisa cobrir individualmente o catálogo completo.")


def write_report(out, names, count, rows, best):
    report = [
        "# Evolução gráfica dos planetas",
        "",
        f"Rodadas concluídas: {len(rows)} de {count}. Melhor versão: **{best.name}**.",
        "",
        "## Baseline",
        "",
        "![Baseline](baseline/galeria.png)",
        "",
    ]
    versions = [out / "baseline", *(row[0] for row in rows)]
    report.extend(
        [
            "## Comparação por corpo",
            "",
            "| Corpo | " + " | ".join(v.name for v in versions) + " |",
            "|---" * (1 + len(versions)) + "|",
        ]
    )
    for name in names:
        cells = [f"![{name}]({v.name}/{quote(name)}.png)" for v in versions]
        report.append("| " + name + " | " + " | ".join(cells) + " |")
    report.append("")
    for folder, changes, verdict, winner in rows:
        report.extend(
            [
                f"## {folder.name}",
                "",
                changes["mudancas"],
                "",
                f"![Galeria]({folder.name}/galeria.png)",
                "",
                verdict["motivo"],
                "",
                f"Versão preservada: **{winner.name}**.",
                "",
                "| Corpo | Comparação visual |",
                "|---|---|",
            ]
        )
        for name in names:
            finding = verdict["planetas"][name].replace("|", "\\|").replace("\n", " ")
            report.append(f"| {name} | {finding} |")
        report.extend(
            [
                "",
                f"[Crítica inicial]({folder.name}/critica.json) · "
                f"[Parecer comparativo]({folder.name}/comparacao.json) · "
                f"[Testes]({folder.name}/testes.log) · [Renderer]({folder.name}/renderer/planet-renderer.js)",
                "",
            ]
        )
    if len(rows) == count:
        report.insert(4, "[Imagem inicial e final lado a lado](antes-e-depois.png)\n")
    (out / "relatorio.md").write_text("\n".join(report))


def run(out, count, exchange, retry=False):
    out.mkdir(parents=True, exist_ok=retry)
    best = out / "baseline"
    if retry:
        names = json.loads((best / "catalogo.json").read_text())
    else:
        names = render(best)
        copy_renderer(RENDERER.parent, best / "renderer")
    rows = []
    previous = best
    for number in range(1, count + 1):
        stage = out / f"rodada-{number}"
        if retry and (stage / "resultado.json").is_file():
            result = json.loads((stage / "resultado.json").read_text())
            best = out / result["melhor"]
            rows.append(
                (
                    stage,
                    json.loads((stage / "developer.json").read_text()),
                    json.loads((stage / "comparacao.json").read_text()),
                    best,
                )
            )
            previous = stage
            continue
        stage.mkdir(exist_ok=retry)
        source = best / "renderer"
        if renderer_files(RENDERER.parent) != renderer_files(source):
            raise ValueError("O renderer de partida mudou durante a execução.")
        rule = (ROOT / "AGENTS.md").read_text()
        images = [best / "galeria.png"]
        catalog = ", ".join(names)
        history = ""
        if previous != out / "baseline":
            history = " Parecer comparativo da rodada anterior: " + json.dumps(
                rows[-1][2], ensure_ascii=False
            )
        if retry and (stage / "renderer" / "planet-renderer.js").is_file():
            if (stage / "comparacao.json").exists():
                raise ValueError("Um parecer anterior já existe para esta candidata.")
            dev = json.loads((stage / "developer.json").read_text())
            complete(json.loads((stage / "critica.json").read_text()), names)
        else:
            critique = session(
                stage,
                "critica",
                f"Planet Visual Critic. Examine a galeria de partida {best.name}. "
                f"Para cada corpo ({catalog}) registre uma observação visual e uma recomendação individual. "
                'Responda em português com JSON {"planetas":{"nome":"observação e recomendação"}}. '
                + rule
                + history,
                images,
                exchange,
                ROOT,
            )
            complete(critique, names)
            with TemporaryDirectory() as tmp:
                work = Path(tmp)
                copy_renderer(source, work)
                dev = session(
                    stage,
                    "developer",
                    "Planet Developer. Edite os arquivos JavaScript existentes do renderizador no diretório "
                    f"{work}. Implemente refinamentos guiados por este parecer: "
                    + json.dumps(critique, ensure_ascii=False)
                    + ". Preserve a assinatura de materialShader usada nos mapas pré-calculados. "
                    'Responda com JSON {"mudancas":"descrição concreta"}. ' + rule,
                    images,
                    exchange,
                    work,
                )
                if not dev["mudancas"].strip() or renderer_files(work) == renderer_files(source):
                    raise ValueError("O desenvolvedor não entregou alterações.")
                copy_renderer(work, stage / "renderer")
        prior = best
        if renderer_files(RENDERER.parent) != renderer_files(source):
            raise ValueError("O renderer mudou enquanto a candidata estava em desenvolvimento.")
        copy_renderer(stage / "renderer", RENDERER.parent)
        try:
            if render(stage) != names:
                raise ValueError("Catálogo inconsistente.")
            with (stage / "testes.log").open("w") as log:
                for script in [
                    "build_offline.cjs",
                    "tests/standalone.cjs",
                    "tests/planet-renderer.cjs",
                    "tests/surface-maps.cjs",
                    "tests/globe-controls.cjs",
                    "tests/exoplanets.cjs",
                    "tests/no-sun.cjs",
                    "tests/comparison.cjs",
                    "tests/lab.cjs",
                ]:
                    subprocess.run(
                        ["node", script], cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=True
                    )
            refs = list(dict.fromkeys([best, previous, stage]))
            review = session(
                stage,
                "comparacao",
                "Planet Visual Critic. Compare as galerias na ordem "
                + ", ".join(p.name for p in refs)
                + f". Referência validada: {best.name}. Candidata: {stage.name}. "
                f"Para cada corpo ({catalog}) descreva ganhos, regressões ou ausência de diferença. "
                "Escolha a candidata apenas se for a melhor global e respeitar iluminação integral. "
                'Responda com JSON {"planetas":{"nome":"comparação"},"aceitar":true ou false,"motivo":"justificativa"}. '
                + rule,
                [p / "galeria.png" for p in refs],
                exchange,
                ROOT,
            )
            complete(review, names)
            if type(review["aceitar"]) is not bool or not review["motivo"].strip():
                raise ValueError("Veredito inválido.")
            if review["aceitar"]:
                best = stage
        finally:
            if best == prior:
                copy_renderer(source, RENDERER.parent)
                subprocess.run(["node", "build_offline.cjs"], cwd=ROOT, check=True)
        previous = stage
        rows.append((stage, dev, review, best))
        save(stage / "resultado.json", dict(partida=prior.name, melhor=best.name))
        write_report(out, names, count, rows, best)
    subprocess.run(["python3", ROOT / "tools/planet-before-after.py", out, best.name], check=True)
    print(out / "relatorio.md", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    parser.add_argument(
        "--exchange",
        action="store_true",
        help="Receber respostas de sessões independentes pelo diretório da rodada.",
    )
    parser.add_argument(
        "--retry-candidate",
        action="store_true",
        help="Retomar após corrigir a candidata arquivada que falhou na validação técnica.",
    )
    args = parser.parse_args()
    if args.retry_candidate and not args.output:
        parser.error("--retry-candidate exige --output")
    count = json.loads((ROOT / "tools" / "planet-evolution.config.json").read_text())["iterations"]
    if type(count) is not int or count < 1:
        parser.error("iterations precisa ser inteiro positivo")
    out = args.output or ROOT / "artifacts/evolucao" / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    with RENDERER.open("rb") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            parser.error("Outra execução já está usando o renderer deste projeto.")
        run(out.resolve(), count, args.exchange, args.retry_candidate)
