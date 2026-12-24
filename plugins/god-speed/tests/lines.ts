// A drawn tree as the lines a person reads, for both suites: a column stacks, a row joins, a bordered box bars its lines,
// a labelled button reads `[ label ]`. Folding at the width is the engine's, so a wrapped text stays one line here.

type Node = { type?: string; props?: Record<string, unknown>; children?: unknown[] };

/** Claude Code's check of a Button's children as 2.1.336 makes it (strings and Text at any depth), in its words. The kit of 2.1.354 takes a Box too, so the suites refuse it here. */
export function refuseStray(node: unknown): void {
  const { type, props = {}, children = [] } = node as Node;
  if (type !== 'Button') return;
  const stray = (each: unknown[]): string | undefined => {
    for (const child of each) {
      if (typeof child === 'string') continue;
      const inner = child as Node;
      const found = inner.type === 'Text' ? stray(inner.children ?? []) : inner.type;
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const found = stray(children);
  if (found !== undefined) throw new Error(`JSX element <Button key="${String(props.key)}"> holds strings and Text, not <${found}>`);
}

export function linesOf(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (typeof node !== 'object' || node === null) return [];
  const { type, props = {}, children = [] } = node as Node;
  refuseStray(node);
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
