/**
 * Finds the concept behind a word. "Quads", "quadriceps", "QUADRICEPS" and "cuádriceps" are one muscle,
 * and the vocabulary (ontology/source) is the only place that says so.
 */
export interface Term {
  id: string;
  label: string;
  alt?: string[];
  hidden?: string[];
  /** The concepts right above it. */
  broader?: string[];
  labels?: Record<string, string[]>;
}

/** The same rule as scripts/ontology/build.mjs, which refuses two concepts with one name. */
export const plain = (text: string): string =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();

export class TermList<T extends Term = Term> {
  private readonly byId = new Map<string, T>();
  private readonly byName = new Map<string, T>();
  private readonly children = new Map<string, string[]>();

  constructor(readonly terms: T[]) {
    for (const term of terms) {
      this.byId.set(term.id, term);
      for (const name of [term.id, term.label, ...(term.alt ?? []), ...(term.hidden ?? []), ...Object.values(term.labels ?? {}).flat()])
        this.byName.set(plain(name), term);
      for (const parent of term.broader ?? []) this.children.set(parent, [...(this.children.get(parent) ?? []), term.id]);
    }
  }

  get(id: string): T | undefined {
    return this.byId.get(id);
  }

  /** The concept a text names, whatever its spelling or language. Nothing when the vocabulary does not know it. */
  find(text: string | null | undefined): T | undefined {
    if (!text) return undefined;
    const name = plain(text);
    return this.byName.get(name) ?? this.byName.get(name.replace(/s$/, '')) ?? this.byName.get(`${name}s`) ?? this.byName.get(plain(text.replace(/\(.*?\)/g, ' ')));
  }

  /** The concepts of a list of texts, each once and in the same order. */
  findAll(texts: string[]): T[] {
    return [...new Set(texts.map((text) => this.find(text)).filter((term): term is T => term !== undefined))];
  }

  /** The concepts right under it. */
  below(id: string): string[] {
    return this.children.get(id) ?? [];
  }

  /** The concept and everything above it, nearest first. */
  up(id: string): string[] {
    const all = [id];
    for (const at of all) for (const parent of this.byId.get(at)?.broader ?? []) if (!all.includes(parent)) all.push(parent);
    return all;
  }

  /** The concept and everything below it. */
  down(id: string): string[] {
    const all = [id];
    for (const at of all) for (const child of this.below(at)) if (!all.includes(child)) all.push(child);
    return all;
  }
}
