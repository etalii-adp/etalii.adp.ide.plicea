/* The findings of an analysis, and the details of one. */
import type { ComponentChildren, VNode } from 'preact';
import { type Of, Severity, type V } from './overview.tsx';
import { type AnalysisFinding, QUALITY_SAID, type RuleBlock, SEVERITY_SAID, minutesSaid } from '../model/report';
import { useSeen } from './graph';
import { type FindingOrder, ORDERS, fileNameOf } from '../model/query';
import { useRule, useSource } from './use-analysis';
import { SEVERITY_MARK } from './parts';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { Sash } from '../../../../../core/client/common/tool/kit';

/* a choice of a filter: a box, what it is, and how many it leaves */
const Choice = ({
  on,
  count,
  toggle,
  title,
  children,
}: {
  on: boolean;
  count: number;
  toggle: () => void;
  title?: string;
  children: ComponentChildren;
}): VNode => (
  <label class={'sa-choice' + (count || on ? '' : ' none')} title={title}>
    <input type="checkbox" checked={on} onChange={toggle} />
    {children}
    <em>{count}</em>
  </label>
);

const Choices = ({ v }: V): VNode => (
  <div class="sa-choices" role="group" aria-label="Filters">
    <h4>Severity</h4>
    {v.severities.map(one => (
      <Choice key={one.key} on={one.on} count={one.count} toggle={one.toggle}>
        <Severity of={one.key} />
        <span>{SEVERITY_SAID[one.key]}</span>
      </Choice>
    ))}
    <h4>About</h4>
    {v.qualities.map(one => (
      <Choice key={one.key} on={one.on} count={one.count} toggle={one.toggle}>
        <span>{QUALITY_SAID[one.key]}</span>
      </Choice>
    ))}
    {v.report?.fixed === undefined ? null : (
      <>
        <h4>Since the last analysis</h4>
        <Choice
          on={v.filter.onlyNew ?? false}
          count={v.report.findings.filter(one => one.isNew).length}
          toggle={() => {
            v.filterBy({ onlyNew: !v.filter.onlyNew });
          }}
        >
          <span>New</span>
        </Choice>
      </>
    )}
    <h4>Rule</h4>
    {v.rules.map(one => (
      <Choice
        key={one.rule}
        on={v.filter.rules?.includes(one.rule) ?? false}
        count={one.count}
        title={`${one.name} (${one.rule})`}
        toggle={() => {
          v.toggleRule(one.rule);
        }}
      >
        <span>{one.name}</span>
      </Choice>
    ))}
    {v.tags.length ? <h4>Tag</h4> : null}
    {v.tags.map(one => (
      <Choice key={one.key} on={one.on} count={one.count} toggle={one.toggle}>
        <span>{one.label}</span>
      </Choice>
    ))}
  </div>
);

const FindingRow = ({ v, one }: V & { one: AnalysisFinding }): VNode => {
  const on = v.shown?.key === one.key;
  const at = useSeen(on);
  return (
    <div
      ref={at}
      class={'sa-row' + (on ? ' on' : '')}
      role="option"
      tabindex={-1}
      aria-selected={on}
      onClick={() => {
        v.show({ finding: one.key });
      }}
      onDblClick={() => {
        if (one.path) {
          v.openAt(one.path, one.line);
        }
      }}
    >
      <Severity of={one.severity} />
      <span class="sa-msg">{one.message}</span>
      {one.isNew ? <span class="pill c-blue">New</span> : null}
      <span class="sa-file" title={one.path}>
        {one.path ? fileNameOf(one.path) : 'The project'}
        {one.line ? `:${one.line}` : ''}
      </span>
      <span class="sa-num">{one.effort ? minutesSaid(one.effort) : ''}</span>
    </div>
  );
};

const Block = ({ of }: { of: RuleBlock }): VNode =>
  of.kind === 'code' ? (
    <pre>{of.text}</pre>
  ) : of.kind === 'heading' ? (
    <h5>{of.text}</h5>
  ) : of.kind === 'item' ? (
    <p class="sa-item">{of.text}</p>
  ) : (
    <p>{of.text}</p>
  );

const FindingDetails = ({ v, one }: V & { one: AnalysisFinding }): VNode => {
  const source = useSource(v, one);
  const rule = useRule(v, one.rule);
  return (
    <div class="sa-details">
      <h2>{one.message}</h2>
      <p class="sa-facts">
        <span style={{ color: SEVERITY_MARK[one.severity][1] }}>{ico(SEVERITY_MARK[one.severity][0])}</span>
        {SEVERITY_SAID[one.severity]} · {QUALITY_SAID[one.quality]}
        {one.effort ? ` · about ${minutesSaid(one.effort)} to fix` : ''}
      </p>
      <div class="sa-acts">
        {one.path ? (
          <button
            type="button"
            class="btn pri"
            onClick={() => {
              v.openAt(one.path, one.line);
            }}
          >
            Open the code
          </button>
        ) : null}
        <button
          type="button"
          class="btn"
          title="Copy this finding as text, to give it to an agent or a colleague"
          onClick={() => {
            v.copy([one]);
          }}
        >
          {ico('copy')}
          Copy
        </button>
        {v.onlyLooks ? null : (
          <a class="btn" href={v.sonarAt(one)} target="_blank" rel="noreferrer">
            {ico('external')}
            SonarQube
          </a>
        )}
      </div>
      {one.path ? (
        <p class="sa-where-at" title={one.path}>
          {one.path}
          {one.line ? `:${one.line}` : ''}
        </p>
      ) : null}
      {source.answer ? (
        <pre class="sa-code" aria-label="The code">
          {source.answer.lines.map((line, index) => {
            const at = (source.answer?.from ?? 1) + index;
            return (
              <div key={at} class={at === one.line ? 'on' : undefined}>
                <i>{at}</i>
                {line || ' '}
              </div>
            );
          })}
        </pre>
      ) : source.refused ? (
        <p class="sa-dim">{source.refused}</p>
      ) : null}
      <h4>
        {rule.answer?.name ?? one.rule} <em>{one.rule}</em>
      </h4>
      {rule.answer?.sections.map(section => (
        <section key={section.title}>
          {section.title ? <h4>{section.title}</h4> : null}
          {section.blocks.map((block, index) => (
            <Block key={index} of={block} />
          ))}
        </section>
      ))}
      {rule.refused ? <p class="sa-dim">{rule.refused}</p> : null}
    </div>
  );
};

/* the list at the left and what is chosen of it at the right, with the sash that divides them */
export const Halves = ({
  v,
  id,
  left,
  right,
}: V & { id: string; left: ComponentChildren; right: ComponentChildren }): VNode => (
  <div class="sa-halves" style={v.sized}>
    <div class="sa-left">{left}</div>
    <Sash id={id} grab={v.resize} />
    <div class="sa-right">{right}</div>
  </div>
);

export const More = ({ v, of }: V & { of: number }): VNode | null =>
  of > v.many ? (
    <button
      type="button"
      class="lnk sa-more"
      onClick={() => {
        v.show({ many: v.many + 200 });
      }}
    >
      Show {Math.min(200, of - v.many)} more of {of}
    </button>
  ) : null;

export const Findings = ({ v }: Of): VNode => (
  <div class="sa-findings">
    <Choices v={v} />
    <Halves
      v={v}
      id="sa-sash-findings"
      left={
        <>
          <div class="sa-list-bar">
            <span>
              {v.findings.length} of {v.report?.found ?? 0}
            </span>
            <select
              class="in"
              aria-label="Order"
              value={v.order}
              onChange={event => {
                v.show({ order: event.currentTarget.value as FindingOrder });
              }}
            >
              {Object.entries(ORDERS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              class="ib"
              title="Copy these findings as text, to give them to an agent or a colleague"
              aria-label="Copy these findings"
              disabled={!v.findings.length}
              onClick={() => {
                v.copy(v.findings);
              }}
            >
              {ico('copy')}
            </button>
          </div>
          <div
            class="scroll sa-list"
            role="listbox"
            aria-label="Findings"
            tabIndex={0}
            onKeyDown={event => {
              const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
              const next = v.findings[v.findings.findIndex(one => one.key === v.finding) + step];
              if (step && next) {
                event.preventDefault();
                v.show({ finding: next.key });
              } else if (event.key === 'Enter' && v.shown?.path) {
                v.openAt(v.shown.path, v.shown.line);
              }
            }}
          >
            {v.findings.slice(0, v.many).map(one => (
              <FindingRow key={one.key} v={v} one={one} />
            ))}
            {v.findings.length ? null : <p class="sa-none">No findings here.</p>}
            <More v={v} of={v.findings.length} />
          </div>
        </>
      }
      right={
        v.shown ? (
          <FindingDetails v={v} one={v.shown} />
        ) : (
          <p class="sa-none">Choose a finding to read its code, why it matters and how it is put right.</p>
        )
      }
    />
  </div>
);
