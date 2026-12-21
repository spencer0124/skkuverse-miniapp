const PART = /<!-- docs-gen:begin ([a-z-]+)((?: [a-z-]+=\S+)*) -->([\s\S]*?)<!-- docs-gen:end \1 -->/g;

function parseArgs(text) {
  return Object.fromEntries(
    text
      .trim()
      .split(/\s+/)
      .filter((pair) => pair !== '')
      .map((pair) => pair.split('=')),
  );
}

export function fill(text, file, transforms) {
  const parts = [];
  const filled = text.replace(PART, (whole, name, args, inner) => {
    const transform = transforms[name];
    if (transform === undefined) throw new Error(`${file}: no docs-gen transform named "${name}"`);
    parts.push(name);
    const output = transform(parseArgs(args), { file });
    if (typeof output !== 'string') throw new Error(`${file}: docs-gen transform "${name}" returned no text`);
    const block = inner.startsWith('\n');
    const body = block ? `\n\n${output}\n\n` : output;
    return `<!-- docs-gen:begin ${name}${args} -->${body}<!-- docs-gen:end ${name} -->`;
  });
  return { text: filled, parts };
}

export function partsOf(text) {
  return [...text.matchAll(PART)].map((match) => match[1]);
}

export function unbalanced(text) {
  const begins = (text.match(/<!-- docs-gen:begin /g) ?? []).length;
  const ends = (text.match(/<!-- docs-gen:end /g) ?? []).length;
  return begins !== ends || begins !== partsOf(text).length;
}
