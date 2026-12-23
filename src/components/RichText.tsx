import { Fragment } from 'react';

/** Paragraphs typed by the shopkeeper. Lines that start with "- " become a bullet list. */
export function RichText({ paragraphs }: { paragraphs: string[] }) {
  return (
    <>
      {paragraphs.map((paragraph, index) => {
        const groups: Array<{ list: boolean; lines: string[] }> = [];
        for (const line of paragraph.split('\n')) {
          const list = /^\s*-\s+/.test(line);
          const last = groups[groups.length - 1];
          if (last && last.list === list) last.lines.push(line);
          else groups.push({ list, lines: [line] });
        }
        return (
          <Fragment key={index}>
            {groups.map((group, groupIndex) =>
              group.list ? (
                <ul key={groupIndex} className="list-disc pl-5 space-y-1">
                  {group.lines.map((line, lineIndex) => (
                    <li key={lineIndex}>{line.replace(/^\s*-\s+/, '')}</li>
                  ))}
                </ul>
              ) : (
                <p key={groupIndex} className="whitespace-pre-line">
                  {group.lines.join('\n')}
                </p>
              ),
            )}
          </Fragment>
        );
      })}
    </>
  );
}
