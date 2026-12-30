#!/usr/bin/env python3
"""Checks the published files with the standard tools: they parse, both formats say the same, and the SHACL rules pass.

    pip install rdflib pyshacl
    python3 scripts/ontology/validate.py
"""
import sys
from pathlib import Path

from pyshacl import validate
from rdflib import Graph
from rdflib.compare import to_isomorphic, graph_diff

folder = Path(__file__).resolve().parents[2] / "public" / "ontology"
turtle = Graph().parse(folder / "massimino.ttl")
jsonld = Graph().parse(folder / "massimino.jsonld", format="json-ld")
same = to_isomorphic(turtle) == to_isomorphic(jsonld)
print(f"{len(turtle)} statements in Turtle, {len(jsonld)} in JSON-LD, the same: {same}")
if not same:
    _, a, b = graph_diff(turtle, jsonld)
    print("only Turtle:", *list(a)[:5], "only JSON-LD:", *list(b)[:5], sep="\n  ")
ok, _, report = validate(turtle, shacl_graph=Graph().parse(folder / "shapes.ttl"), ont_graph=None, inference="none")
print("SHACL rules pass" if ok else report)

# The questions the vocabulary exists for: each must find something
QUESTIONS = {
    "Which muscles are in the glutes?": "SELECT ?x { ?x skos:broader+ <https://massimino.fitness/vocabulary/muscles/glutes> }",
    "What is another word for quads?": 'SELECT ?x { ?c skos:altLabel "quads"@en ; skos:prefLabel ?x }',
    "Which exercises share a pattern with the bench press?": "SELECT ?x { <https://massimino.fitness/vocabulary/exercise-families/bench-press> mo:hasMovementPattern ?p . ?x mo:hasMovementPattern ?p }",
    "Which variants does the deadlift have?": "SELECT ?x { ?x skos:broader <https://massimino.fitness/vocabulary/exercise-families/deadlift> }",
    "Which equipment is a free weight?": "SELECT ?x { ?x skos:broader+ <https://massimino.fitness/vocabulary/equipment/free-weights> }",
    "Which parts does the deltoid have?": "SELECT ?x { ?x mo:partOf <https://massimino.fitness/vocabulary/muscles/deltoid> }",
    "In which unit is the load?": "SELECT ?x { <https://massimino.fitness/vocabulary/measures/load> schema:unitCode ?x }",
}
failed = False
for question, query in QUESTIONS.items():
    n = len(list(turtle.query(query)))
    failed |= n == 0
    print(f"  {n:3} answers: {question}")
sys.exit(0 if ok and same and not failed else 1)
