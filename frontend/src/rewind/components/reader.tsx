import React, { useEffect, useState } from 'react';
import './reader.css';

import Participants from '../Participants'
import { displayDate, heroInfo, illustrate, imageUrl, type Game, type Hero } from '../journal'

type ReaderProps = {
  game: Game
  heroes: Hero[]
  draft?: string
  onClose: () => void
  onEdit?: () => void
}

function parseFrontmatter(raw: string) {
  // убираем BOM
  raw = raw.replace(/^\uFEFF/, '');

  const match = raw.match(
    /^---\s*[\r\n]+([\s\S]*?)[\r\n]+---[\r\n]*/
  );

  if (!match) {
    return {
      fm: {} as Record<string, string | string[]>,
      body: raw.trim(),
    };
  }

  const fmRaw = match[1];
  const body = raw.slice(match[0].length).trim();

  const fm: Record<string, string | string[]> = {};

  for (const line of fmRaw.split(/\r?\n/)) {
    const idx = line.indexOf(':');

    if (idx === -1) continue;

    const key = line.slice(0, idx).trim();

    let value: string | string[] = line.slice(idx + 1).trim();

    // characters: [ "a", "b" ]
    if (value.startsWith('[') && value.endsWith(']')) {
      try {
        value = JSON.parse(value);
      } catch {
        value = [];
      }
    }

    fm[key] = value;
  }

  return {
    fm,
    body,
  };
}

function renderInline(text: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let last = 0;
  const re = /(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[2]) parts.push(<strong key={m.index}>{m[2]}</strong>);
    else if (m[3]) parts.push(<em key={m.index}>{m[3]}</em>);
    else if (m[4]) parts.push(<code key={m.index}>{m[4]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : <>{parts}</>;
}


export default function Reader({ game, heroes, draft, onClose, onEdit }: ReaderProps) {
  const [raw, setRaw] = useState(draft)
  const [error, setError] = useState('')
  const [large, setLarge] = useState(false)
  useEffect(() => {
    if (draft !== undefined) return
    const controller = new AbortController()
    fetch(game.content, { signal: controller.signal, cache: 'no-store' }).then(response => {
      if (!response.ok) throw Error()
      return response.text()
    }).then(setRaw).catch(() => {
      if (!controller.signal.aborted) setError('Не удалось загрузить текст игры.')
    })
    return () => controller.abort()
  }, [game.content, draft])

  const { fm, body } = parseFrontmatter(raw || '')
  const party = heroes.length ? heroes : Array.isArray(fm.characters) ? fm.characters.map(heroInfo) : []
  const cover = imageUrl(game.cover)
  // Simple block renderer: headings, blockquote, code blocks, paragraphs
  function renderBody() {
    const lines = illustrate(game, body).split(/\r?\n/);
    const out: React.ReactNode[] = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (line.startsWith('```')) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        out.push(<pre className="reader-code" key={i}><code>{codeLines.join('\n')}</code></pre>);
        i++;
        continue;
      }
      if (/^#{1,6}\s/.test(line)) {
        const level = line.match(/^#+/)![0].length;
        const text = line.replace(/^#{1,6}\s/, '');
        switch (level) {
          case 1: out.push(<h1 key={i}>{renderInline(text)}</h1>); break;
          case 2: out.push(<h2 key={i}>{renderInline(text)}</h2>); break;
          case 3: out.push(<h3 key={i}>{renderInline(text)}</h3>); break;
          case 4: out.push(<h4 key={i}>{renderInline(text)}</h4>); break;
          case 5: out.push(<h5 key={i}>{renderInline(text)}</h5>); break;
          default: out.push(<h6 key={i}>{renderInline(text)}</h6>); break;
        }
        i++;
        continue;
      }
      if (line.startsWith('>')) {
        const q: string[] = [];
        while (i < lines.length && lines[i].startsWith('>')) {
          q.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        out.push(<blockquote className="reader-quote" key={i}>{renderInline(q.join('\n'))}</blockquote>);
        continue;
      }
      const picture = line.trim().match(/^!\[([^\]]*)\]\((.+)\)$/)
      if (picture && imageUrl(picture[2])) {
        out.push(<img key={i} loading="lazy" src={picture[2]} alt={picture[1]} />)
        i++
        continue
      }
      // paragraph (collect until empty line)
      if (line.trim() === '') {
        i++; continue;
      }
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() !== '' && (!para.length || !lines[i].trim().startsWith('!['))) {
        para.push(lines[i]); i++;
      }
      out.push(<p key={i}>{renderInline(para.join('\n'))}</p>);
    }
    return out;
  }


  return <div className="journal-reader" role="dialog" aria-modal="true" aria-label={game.title}>
    <div className="journal-page">
      <header className="journal-bar">
        <button aria-label="Закрыть чтение" onClick={onClose}>‹</button>
        <button aria-label="Крупный текст" aria-pressed={large} onClick={() => setLarge(!large)}>Aa</button>
        {onEdit && <button onClick={onEdit}>✎ Править</button>}
      </header>
      {cover && <img className="journal-cover" src={cover} alt="" onError={e => e.currentTarget.hidden = true} />}
      <div className="journal-heading">
        <time>{[game.location, displayDate(game.date)].filter(Boolean).join(' · ')}</time>
        <h1>{game.title}</h1>
        {!!party.length && <div>Участники</div>}
      </div>
      <Participants heroes={party} />
      <article className={large ? 'journal-prose large' : 'journal-prose'}>
        {error || (raw === undefined ? 'Загрузка…' : body && renderBody())}
      </article>
    </div>
  </div>
}
