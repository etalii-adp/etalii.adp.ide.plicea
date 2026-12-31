/* The designer of a writing system: its signs as cards, its words as a list, and its rules, each of which is turned on
   and off and shows what it does. */
import type { VNode } from 'preact';
import { useState } from 'preact/hooks';
import { Search, Side, Tab, TabCount, TabStrip } from '../../../../../core/client/portal/tool/kit';
import type { Rule } from '../document';
import { setRule } from '../model/edits';
import { RULE_KINDS, SIGN_KINDS } from '../model/kinds';
import { readText } from '../model/read';
import { Glyph } from './glyph.tsx';
import type { Signs } from './use-signs';

const SignCards = ({ signs, sought }: { signs: Signs; sought: string }): VNode => {
  const { doc, ids, pick } = signs;
  const found = new Map<string, number>();
  for (const mark of doc.texts.flatMap(one => one.marks ?? [])) {
    if (mark.sign && mark.sure) {
      found.set(mark.sign, (found.get(mark.sign) ?? 0) + 1);
    }
  }
  return (
    <>
      {SIGN_KINDS.map(kind => {
        const own = doc.signs.filter(
          one => one.kind === kind.kind && `${one.code} ${one.name} ${one.says ?? ''}`.toLowerCase().includes(sought),
        );
        return own.length ? (
          <section key={kind.kind} class={`language-signs-set ${kind.kind}`}>
            <h3>
              {kind.many} <small>{own.length}</small> <span>{kind.about}</span>
            </h3>
            <div class="language-signs-cards">
              {own.map(sign => (
                <button
                  type="button"
                  key={sign.id}
                  data-el={sign.id}
                  class={'language-signs-sign' + (ids.includes(sign.id) ? ' on' : '')}
                  title={sign.note}
                  onClick={() => {
                    pick(sign.id);
                  }}
                >
                  <Glyph sign={sign} />
                  <b>
                    {sign.says ?? (sign.kind === 'silent' ? 'silent' : '')}
                    {sign.also ? <i> / {sign.also}</i> : null}
                  </b>
                  <span>
                    {sign.code} {sign.name}
                  </span>
                  {found.get(sign.id) ? <em title="How often a person named it in a picture">{found.get(sign.id)}×</em> : null}
                </button>
              ))}
            </div>
          </section>
        ) : null;
      })}
    </>
  );
}; // prettier-ignore
const WordList = ({ signs, sought }: { signs: Signs; sought: string }): VNode => {
  const { doc, ids, pick } = signs;
  return (
    <table class="language-signs-words">
      <thead>
        <tr>
          <th>Written</th>
          <th>Says</th>
          <th>Means</th>
          <th>Kind</th>
          <th>Source</th>
        </tr>
      </thead>
      <tbody>
        {doc.words
          .filter(one => `${one.says} ${one.means} ${one.class}`.toLowerCase().includes(sought))
          .map(word => (
            <tr
              key={word.id}
              data-el={word.id}
              class={ids.includes(word.id) ? 'on' : ''}
              onClick={() => {
                pick(word.id);
              }}
            >
              <td>
                <span class="language-signs-spelled">
                  {word.signs.map((id, at) => (
                    <Glyph key={at} sign={doc.signs.find(one => one.id === id)} />
                  ))}
                </span>
              </td>
              <td>
                <i>{word.says}</i>
              </td>
              <td>
                <b>{word.means}</b>
              </td>
              <td>{word.class}</td>
              <td class="source">{word.source}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
};
/* the words of an order as they are written, with the number each is read at */
const Order = ({ rule }: { rule: Rule }): VNode => (
  <div class="language-signs-order">
    {(rule.classes ?? []).map((name, at) => (
      <span key={`${name}${at}`}>
        <small>{(rule.reads ?? []).indexOf(at + 1) + 1 || '?'}</small>
        {name}
      </span>
    ))}
    <b>
      {(rule.means ?? '').replace(/\{(\d+)\}/g, (_, at: string) => `‹${rule.classes?.[Number(at) - 1] ?? '?'}›`)}
    </b>
  </div>
);
const RuleCards = ({ signs, sought }: { signs: Signs; sought: string }): VNode => {
  const { doc, ids, pick, change, locked } = signs;
  const used = new Map<string, string[]>();
  for (const text of doc.texts) {
    for (const { rule } of readText(doc, text).rules) {
      used.set(rule.id, [...(used.get(rule.id) ?? []), text.name]);
    }
  }
  return (
    <div class="language-signs-rules">
      {doc.rules
        .filter(one => `${one.name} ${one.about ?? ''}`.toLowerCase().includes(sought))
        .map(rule => (
          <article
            key={rule.id}
            data-el={rule.id}
            class={'language-signs-rule' + (ids.includes(rule.id) ? ' on' : '') + (rule.off ? ' off' : '')}
            onClick={() => {
              pick(rule.id);
            }}
          >
            <header>
              <button
                type="button"
                class="language-signs-switch"
                role="switch"
                aria-checked={!rule.off}
                aria-label={rule.name}
                title={rule.off ? 'Turn the rule on' : 'Turn the rule off'}
                disabled={locked}
                onClick={event => {
                  event.stopPropagation();
                  void change(now => {
                    setRule(now, rule.id, { off: rule.off ? undefined : true });
                  });
                }}
              />
              <b>{rule.name}</b>
              <small>{RULE_KINDS.find(one => one.is === rule.is)?.name}</small>
            </header>
            {rule.is === 'order' ? <Order rule={rule} /> : null}
            {rule.is === 'swap' ? (
              <div class="language-signs-order">
                <span>{rule.from}</span>
                <b>is written as</b>
                <span>{rule.to}</span>
              </div>
            ) : null}
            <p>{rule.about}</p>
            <footer>
              {used.has(rule.id) ? <span>At work in {used.get(rule.id)?.join(', ')}</span> : <span>Not used yet</span>}
              {rule.source ? <cite>{rule.source}</cite> : null}
            </footer>
          </article>
        ))}
    </div>
  );
};
const TABS = [
  ['signs', 'Signs'],
  ['words', 'Words'],
  ['rules', 'Rules'],
] as const;
const chosen = new Map<string, string>();
export const Designer = ({ signs }: { signs: Signs }): VNode => {
  const { doc, item } = signs;
  const [tab, setTab] = useState(chosen.get(item.id) ?? 'signs');
  const [typed, seek] = useState('');
  const sought = typed.trim().toLowerCase();
  return (
    <div class="language-signs-designer">
      <Side>
        <Search value={typed} find={seek} label="Search the signs, the words and the rules" />
      </Side>
      <TabStrip label="Parts of the writing system">
        {TABS.map(([id, label]) => (
          <Tab
            key={id}
            on={tab === id}
            choose={() => {
              chosen.set(item.id, id);
              setTab(id);
            }}
          >
            {label} <TabCount count={doc[id].length} />
          </Tab>
        ))}
      </TabStrip>
      <div class="language-signs-scroll">
        {tab === 'signs' ? <SignCards signs={signs} sought={sought} /> : null}
        {tab === 'words' ? <WordList signs={signs} sought={sought} /> : null}
        {tab === 'rules' ? <RuleCards signs={signs} sought={sought} /> : null}
      </div>
    </div>
  );
};
