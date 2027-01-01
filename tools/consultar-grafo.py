"""Consultas de leitura para o índice Graphify do Galaxy Simulator."""

import argparse
import os
import re
import shutil
import subprocess
import sys
from collections import defaultdict
from functools import cache
from importlib.util import find_spec
from io import StringIO
from itertools import islice
from pathlib import Path

# uv e pipx isolam o pacote no ambiente do executável. Não executar o caminho
# absoluto salvo por outro checkout em graphify-out/.graphify_python.
if find_spec("graphify") is None:
    executable = shutil.which("graphify")
    if executable:
        python = Path(executable).resolve().with_name("python")
        if python.is_file() and python.parent != Path(sys.executable).parent:
            os.execv(python, [str(python), "-IB", *sys.argv])
    sys.exit("Graphify indisponível. Use o Python do ambiente que contém graphifyy.")

from graphify import terse
from graphify.detect import ignored_predicate
from graphify.paths import read_graph_json
from graphify.security import check_graph_file_size_cap

ROOT = Path.cwd()
INDEX = ROOT / "graphify-out/graph.json"
IGNORE = ROOT / ".graphifyignore"
COMMANDS = (
    "find",
    "def",
    "callers",
    "callees",
    "chain",
    "tests",
    "importers",
    "outline",
    "read",
    "query",
    "path",
    "explain",
)
TRAVERSALS = {"query", "path", "explain"}
DEFAULT_LIMITS = {"find": 5, "read": 20}
WEB_SOURCES = "*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,html,glsl,vert,frag}"


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=COMMANDS)
    parser.add_argument(
        "target", help="símbolo, arquivo, arquivo:linha ou termos entre aspas"
    )
    parser.add_argument("destination", nargs="?", help="destino de chain ou path")
    parser.add_argument("--limit", type=int, help="resultados por página")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--width", type=int, default=200, help="caracteres por linha")
    parser.add_argument(
        "--depth", type=int, default=1, help="saltos em callers, query e explain"
    )
    parser.add_argument(
        "--budget", type=int, default=500, help="tokens aproximados da busca ampla"
    )
    parser.add_argument(
        "--dfs", action="store_true", help="busca em profundidade para query"
    )
    args = parser.parse_args()
    if (args.command in {"chain", "path"}) != bool(args.destination):
        parser.error("chain e path exigem dois alvos. Para vários termos, use aspas.")
    if not args.target.strip():
        parser.error("Informe um alvo.")
    if args.limit is None:
        args.limit = DEFAULT_LIMITS.get(args.command, 10)
    if not (1 <= args.limit <= 100 and args.offset >= 0 and 40 <= args.width <= 1000):
        parser.error("Use --limit 1…100, --offset ≥ 0 e --width 40…1000.")
    if not (1 <= args.depth <= 6 and 50 <= args.budget <= 4000):
        parser.error("Use --depth 1…6 e --budget 50…4000.")
    if args.depth != 1 and args.command not in {"callers", "query", "explain"}:
        parser.error("--depth vale para callers, query e explain.")
    if args.dfs and args.command != "query":
        parser.error("--dfs vale para query.")
    return args


def bounded(text, width):
    return text if len(text) <= width else text[: width - 1] + "…"


def display(lines, args, stream=sys.stdout):
    # O Graphify pode incluir todas as arestas mesmo acima do orçamento.
    # O segundo limite usa a mesma estimativa da biblioteca (3 caracteres/token).
    lines = list(dict.fromkeys(line for line in lines if line.strip()))
    remaining = args.budget * 3 - 40 if args.command in TRAVERSALS else None
    end = args.offset
    for line in lines[args.offset : args.offset + args.limit]:
        text = bounded(line, args.width)
        if remaining is not None:
            if len(text) + 1 > remaining and end > args.offset:
                break
            text = bounded(text, remaining - 1)
            remaining -= len(text) + 1
        print(text, file=stream)
        end += 1
    if end < len(lines):
        print(f"+{len(lines) - end} resultados. Use --offset {end}.", file=stream)
    if not lines:
        print("Sem ocorrências no recorte consultado.", file=stream)
    elif args.offset >= len(lines):
        print(f"Página vazia. Total de resultados: {len(lines)}.", file=stream)


def load_index():
    if not INDEX.is_file():
        sys.exit("Índice ausente. Gere o grafo com /graphify .")
    if not IGNORE.is_file():
        sys.exit("Execute na raiz do projeto com .graphifyignore disponível.")
    check_graph_file_size_cap(INDEX)
    data = read_graph_json(INDEX)
    ignored = ignored_predicate(ROOT, gitignore=False)

    @cache
    def included(name):
        if not name:
            return True  # dependências externas sem arquivo
        file = (ROOT / name).resolve()
        return file.is_relative_to(ROOT) and not ignored(file)

    # Um índice anterior à configuração de exclusões ainda pode conter pacotes.
    nodes = [node for node in data["nodes"] if included(node.get("source_file"))]
    for node in nodes:
        # As funções embutidas nos shaders têm rótulos como "plumeDensity() [GLSL]".
        node["label"] = node.get("label", "").removesuffix(" [GLSL]")
    ids = {node["id"] for node in nodes}
    edges = data["links"] if "links" in data else data.pop("edges")
    links = [
        edge
        for edge in edges
        if edge["source"] in ids
        and edge["target"] in ids
        and included(edge.get("source_file"))
    ]
    for edge in links:
        if "also_seen" in edge:
            edge["also_seen"] = [
                site for site in edge["also_seen"] if included(site.get("source_file"))
            ]
        reverse = edge.get("reverse_call")
        if isinstance(reverse, dict) and not included(reverse.get("source_file")):
            del edge["reverse_call"]
    return {**data, "nodes": nodes, "links": links}


def source_lines(name, start, count):
    file = (ROOT / name).resolve()
    if not file.is_relative_to(ROOT) or not file.is_file():
        raise ValueError(f"Fonte ausente ou fora do projeto: {name}")
    with file.open(encoding="utf-8", errors="replace") as stream:
        return [
            line.rstrip("\n") for line in islice(stream, start - 1, start - 1 + count)
        ]


class SourceIndex(terse.TerseGraph):
    """Usar as relações do Graphify sem guardar cópias dos fontes inteiros."""

    def source_line(self, source_file, line):
        if not source_file or not line:
            return ""
        lines = source_lines(source_file, line, 1)
        return lines[0].strip() if lines else ""

    def restrict_file(self, filename):
        # No Graphify 0.9.136, até um caminho completo é comparado pelo nome
        # do arquivo. Há, por exemplo, dois módulos chamados simulation.js.
        if "/" not in filename:
            return
        path = Path(filename)
        if not any(
            node.get("source_file") == path.as_posix() for node in self.nodes.values()
        ):
            raise ValueError(f"Arquivo ausente no índice: {filename}")
        self.nodes = {
            key: node
            for key, node in self.nodes.items()
            if Path(node.get("source_file", "")).name != path.name
            or node["source_file"] == path.as_posix()
        }


def excerpt(graph, args):
    name, _, number = args.target.rpartition(":")
    if not number.isdecimal() or int(number) < 1:
        raise ValueError("Use read arquivo:linha com numeração a partir de 1.")
    if not any(node.get("source_file") == name for node in graph.nodes.values()):
        raise ValueError(
            "Arquivo fora do índice. Confira o caminho ou use uma busca literal restrita."
        )
    start = int(number) + args.offset
    lines = source_lines(name, start, args.limit)
    if not lines:
        raise ValueError("Linha fora do arquivo.")
    for line, text in enumerate(lines, start):
        print(bounded(f"{line}  {text}", args.width))


def words(text):
    # Preservar fronteiras de camelCase. "star" não deve promover "start()".
    text = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", text)
    parts = set(re.findall(r"[^\W_]+", text.casefold()))
    return parts | {part[:-1] for part in parts if len(part) > 3 and part.endswith("s")}


def candidates(graph, text):
    terms = set(text.casefold().split())
    ranked = []
    for node in graph.nodes.values():
        label = node.get("label", "")
        name = node.get("source_file", "")
        if not label or not name:
            continue
        symbol = label.removesuffix("()").casefold()
        direct = words(label) & terms
        if direct or any(term in symbol for term in terms):
            context = words(name) & terms
            location = terse._fmt_def(graph, node, with_text=False)
            ranked.append(
                (
                    -len(direct | context),
                    -len(direct),
                    not name.startswith("src/"),
                    symbol not in terms,
                    not node.get("_callable"),
                    not name.startswith("src/domain/"),
                    len(symbol),
                    f"{location}  {label}",
                )
            )
    return [row[-1] for row in sorted(ranked)]


def cross_check(graph, node, known, tests_only):
    """Conferir só a chamada direta. O rg devolve o nome, nunca a linha inteira."""
    symbol = node["label"].removesuffix("()").split(".")[-1]
    extension = Path(node["source_file"]).suffix
    pattern = "*.py" if extension == ".py" else WEB_SOURCES
    command = [
        "rg",
        "--no-config",
        "--ignore-file",
        str(IGNORE),
        "--type-add",
        f"sourcecode:{pattern}",
        "-t",
        "sourcecode",
        "--only-matching",
        "--no-heading",
        "--with-filename",
        "--line-number",
        "--null",
        "--",
        r"\b" + re.escape(symbol) + r"\s*\(",
        "tests" if tests_only else ".",
    ]
    try:
        result = subprocess.run(
            command, capture_output=True, text=True, timeout=15, check=False
        )
    except (OSError, subprocess.TimeoutExpired):
        result = None
    if result is None or result.returncode not in (0, 1):
        print(
            "Aviso: rg não concluiu a conferência. Cobertura limitada ao índice.",
            file=sys.stderr,
        )
        return []
    extra = []
    for hit in result.stdout.splitlines():
        name, _, match = hit.partition("\0")
        name = Path(name).as_posix()
        line = int(match.split(":", 1)[0])
        if (name, line) in known:
            continue
        known.add((name, line))
        text = graph.source_line(name, line)
        if not re.search(
            r"\b(?:function|def|class)\s+" + re.escape(symbol) + r"\s*\(", text
        ):
            extra.append((name, line, f"{symbol}() [texto, verificar]"))
    return sorted(extra)


def callers(graph, node, args):
    # _caller_rows recupera também also_seen e o sentido de chamadas recíprocas.
    known = {(node["source_file"], terse._loc_to_int(node.get("source_location")))}
    frontier = [node["id"]]
    seen = set(frontier)
    uncertain = {
        (graph.edge_src(edge), graph.edge_tgt(edge))
        for edge in graph.links
        if edge.get("relation") == "indirect_call"
        or edge.get("confidence") in {"AMBIGUOUS", "INFERRED"}
    }
    # Funções aninhadas podem apontar para a mesma linha. Manter os dois
    # rótulos sem cobrar pela localização repetida.
    sites = defaultdict(list)
    for depth in range(1, args.depth + 1):
        following = []
        for target in frontier:
            for name, line, label, caller in terse._caller_rows(graph, target):
                if depth == 1:
                    known.add((name, line))
                route = "" if depth == 1 else f" → {graph.nodes[target]['label']}"
                caution = (
                    " [verificar relação]" if (caller, target) in uncertain else ""
                )
                location = f"{name}:{line}" if line else name
                sites[location].append(f"{label}{route}{caution}")
                if caller not in seen and caller in graph.nodes:
                    seen.add(caller)
                    following.append(caller)
        frontier = following
        if not frontier:
            break
    for name, line, label in cross_check(graph, node, known, tests_only=False):
        sites[f"{name}:{line}"].append(label)
    return [
        f"{location}  {' / '.join(dict.fromkeys(labels))}"
        for location, labels in sites.items()
    ]


def tests(graph, target, node):
    # cmd_tests também encontra uso de uma classe através dos seus métodos.
    output = StringIO()
    terse.cmd_tests(graph, target, output, sys.stderr)
    rows = [
        line
        for line in output.getvalue().splitlines()
        if not line.startswith("no tests found")
    ]
    known = {(node["source_file"], terse._loc_to_int(node.get("source_location")))}
    for row in rows:
        match = re.match(r"(.+?):(\d+)  ", row)
        if match:
            known.add((match[1], int(match[2])))
    for name, line, label in cross_check(graph, node, known, tests_only=True):
        rows.append(f"{name}:{line}  {label}")
    return rows


def structural(graph, args):
    command, target = args.command, args.target
    if command == "find":
        return candidates(graph, target)
    if command in {"importers", "outline"}:
        graph.restrict_file(target)
    elif ":" in target:
        graph.restrict_file(target.split(":", 1)[0])
    if args.destination and ":" in args.destination:
        graph.restrict_file(args.destination.split(":", 1)[0])
    output, warnings = StringIO(), StringIO()
    if command in {"callers", "tests"}:
        node = terse._resolve_one(graph, target, output, warnings)
        if isinstance(node, dict):
            if command == "tests":
                return tests(graph, target, node)
            return callers(graph, node, args)
        status = node
    elif command == "chain":
        status = terse.cmd_chain(graph, target, args.destination, output, warnings)
    else:
        action = {
            "def": terse.cmd_def,
            "callees": terse.cmd_callees,
            "outline": terse.cmd_outline,
            "importers": terse.cmd_importers,
        }[command]
        status = action(graph, target, output, warnings)
    lines = output.getvalue().splitlines()
    notes = warnings.getvalue().splitlines()
    if status:
        display(notes + lines, args, sys.stderr)
        sys.exit(status)
    if notes:
        display(notes, args, sys.stderr)
    return lines


def traversal(data, args):
    # As funções de leitura preservam o algoritmo do Graphify. A CLI de query,
    # path e explain também atualizaria cache/last_query_stamp.
    from graphify.paths import load_node_link_graph
    from graphify.serve import _query_graph_text, _shortest_path_text

    if args.command == "path":
        graph = load_node_link_graph({**data, "directed": True})
        text = _shortest_path_text(
            graph, {"source": args.target, "target": args.destination}
        )
    else:
        graph = load_node_link_graph(data)
        text = _query_graph_text(
            graph,
            args.target,
            mode="dfs" if args.dfs else "bfs",
            depth=args.depth,
            token_budget=args.budget,
            seeds=[args.target] if args.command == "explain" else None,
        )
    lines = []
    for line in text.splitlines():
        # Reduzir a apresentação sem perder os alertas de cobertura ou a
        # confiança das arestas. Conservar a linha original se o formato mudar.
        if line.startswith(("[i] Complete answer over budget", "... (truncated —")):
            continue
        if line.startswith("Traversal:") and "NODE " in text:
            continue
        if line.startswith("[!] TRUNCATED:"):
            line = "Busca parcial. Aumente --budget se faltar evidência."
        node = re.fullmatch(
            r"NODE (.+) \[src=(.+?) loc=L(\d+)(?: community=.*)?\]", line
        )
        if node:
            line = f"{node[2]}:{node[3]}  {node[1]}"
        lines.append(line)
    return lines


def main():
    args = arguments()
    data = load_index()
    if args.command in TRAVERSALS:
        display(traversal(data, args), args)
        return
    graph = SourceIndex(data, ROOT)
    if args.command == "read":
        excerpt(graph, args)
        return
    display(structural(graph, args), args)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as error:
        sys.exit(bounded(f"Falha na consulta: {error}", 200))
