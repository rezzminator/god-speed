// A drawn tree as the lines a person reads, for both suites: a column stacks, a row joins, a bordered box bars its lines,
// a labelled button reads `[ label ]`. Folding at the width is the engine's, so a wrapped text stays one line here.

type Node = { type?: string; props?: Record<string, unknown>; children?: unknown[] };

export function linesOf(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (typeof node !== 'object' || node === null) return [];
  const { type, props = {}, children = [] } = node as Node;
  if (type === 'Text') return [children.map((c) => linesOf(c).join('')).join('')];
  if (type === 'Button' && children.length === 0) return [`[ ${String(props.label)} ]`];
  const drawn = children.map(linesOf), isRow = (type === 'Box' || type === 'Button') && props.flexDirection !== 'column';
  const lines = isRow
    ? Array.from({ length: Math.max(0, ...drawn.map((d) => d.length)) }, (_, i) => drawn.map((d) => d[i] ?? '').filter((text) => text !== '').join(' '.repeat(Number(props.columnGap ?? 0))))
    : drawn.flat();
  return props.borderStyle === undefined ? lines : lines.map((line) => `│ ${line}`);
}

/** Every button of the tree by its key, with what `read` takes from it. */
export function buttonsOf<T>(node: unknown, read: (button: Record<string, unknown>) => T): Map<string, T> {
  const found = new Map<string, T>();
  const walk = (each: unknown): void => {
    if (typeof each !== 'object' || each === null) return;
    const el = each as Node;
    if (el.type === 'Button') found.set(String(el.props?.key), read(each as Record<string, unknown>));
    for (const child of el.children ?? []) walk(child);
  };
  walk(node);
  return found;
}
