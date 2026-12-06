import { Fragment, type ReactNode } from 'react';

type Block =
  | { type: 'h1' | 'h2' | 'h3' | 'p'; text: string }
  | { type: 'ul' | 'ol'; items: string[] };

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function parse(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.trim().length === 0) continue;

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const level = heading[1]?.length ?? 1;
      blocks.push({
        type: level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3',
        text: heading[2] ?? '',
      });
      continue;
    }

    const bullet = line.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      const items: string[] = [bullet[1] ?? ''];
      while (index + 1 < lines.length) {
        const next = (lines[index + 1] ?? '').match(/^[-*]\s+(.*)$/);
        if (!next) break;
        items.push(next[1] ?? '');
        index += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    const numbered = line.match(/^\d+\.\s+(.*)$/);
    if (numbered) {
      const items: string[] = [numbered[1] ?? ''];
      while (index + 1 < lines.length) {
        const next = (lines[index + 1] ?? '').match(/^\d+\.\s+(.*)$/);
        if (!next) break;
        items.push(next[1] ?? '');
        index += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paragraph: string[] = [line];
    while (index + 1 < lines.length) {
      const next = lines[index + 1] ?? '';
      if (
        next.trim().length === 0 ||
        /^(#{1,3})\s+/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next)
      ) {
        break;
      }
      paragraph.push(next);
      index += 1;
    }
    blocks.push({ type: 'p', text: paragraph.join(' ') });
  }

  return blocks;
}

/** Semantic, print-friendly rendering of the editable Markdown brief. */
export function BriefDocument({ markdown }: { markdown: string }) {
  const blocks = parse(markdown);

  return (
    <div className="print-document">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'ul':
            return (
              <ul key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{inline(item)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{inline(item)}</li>
                ))}
              </ol>
            );
          case 'h1':
          case 'h2':
          case 'h3': {
            const Heading = block.type;
            return <Heading key={index}>{inline(block.text)}</Heading>;
          }
          default:
            return <p key={index}>{inline(block.text)}</p>;
        }
      })}
    </div>
  );
}
