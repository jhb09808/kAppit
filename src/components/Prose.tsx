import { Fragment, type ReactNode } from "react";

/**
 * A markdown renderer for the two legal documents, and nothing else.
 *
 * A real markdown library is 40 kB into a bundle that is already too big, to
 * render a vocabulary of six things. This handles exactly what privacy.md and
 * terms.md use: headings, paragraphs, bullets, bold, and links. Anything else
 * in those files will render as plain text, which is a loud enough failure to
 * notice while writing them.
 *
 * The documents are ours, so there is no untrusted input here. If that ever
 * stops being true, this is not the thing to render it with.
 */

const LINK = /\[([^\]]+)\]\(([^)]+)\)/;
const BOLD = /\*\*([^*]+)\*\*/;

/** Bold and links, applied to one line. */
function inline(text: string, key = 0): ReactNode[] {
  const link = LINK.exec(text);
  if (link) {
    const [whole, label, href] = link;
    const before = text.slice(0, link.index);
    const after = text.slice(link.index + whole.length);
    return [
      ...inline(before, key),
      <a key={`l${key}${link.index}`} href={href}>{label}</a>,
      ...inline(after, key + 1),
    ];
  }

  const bold = BOLD.exec(text);
  if (bold) {
    const [whole, body] = bold;
    const before = text.slice(0, bold.index);
    const after = text.slice(bold.index + whole.length);
    return [
      ...inline(before, key),
      <strong key={`b${key}${bold.index}`}>{body}</strong>,
      ...inline(after, key + 1),
    ];
  }

  return text ? [<Fragment key={`t${key}`}>{text}</Fragment>] : [];
}

export default function Prose({ source }: { source: string }) {
  const out: ReactNode[] = [];
  let bullets: string[] = [];

  const flush = () => {
    if (!bullets.length) return;
    const items = bullets;
    bullets = [];
    out.push(
      <ul key={`u${out.length}`}>
        {items.map((b, i) => <li key={i}>{inline(b)}</li>)}
      </ul>,
    );
  };

  for (const raw of source.split("\n\n")) {
    const block = raw.trim();
    if (!block) continue;

    if (block.startsWith("- ")) {
      // A run of bullets separated by single newlines arrives as one block.
      for (const line of block.split("\n")) {
        if (line.startsWith("- ")) bullets.push(line.slice(2));
      }
      continue;
    }

    flush();

    if (block.startsWith("## ")) out.push(<h2 key={out.length}>{inline(block.slice(3))}</h2>);
    else if (block.startsWith("# ")) out.push(<h1 key={out.length}>{inline(block.slice(2))}</h1>);
    else out.push(<p key={out.length}>{inline(block.replace(/\n/g, " "))}</p>);
  }

  flush();
  return <>{out}</>;
}
