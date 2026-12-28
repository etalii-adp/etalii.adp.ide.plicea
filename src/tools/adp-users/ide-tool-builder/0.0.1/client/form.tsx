/* The form of the Tool builder: what the tool is, what it is applied to, the tools it is made with and what it
   reaches. */
import type { VNode } from 'preact';
import { type Purpose, PURPOSES } from '../../../../../core/platform/kind';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { APPLIES_TO, COLOURS, PLACES, TOOL_IS } from '../document';
import { type BuilderPage, IS, OFTEN, TO } from './page';
import { Cards, Choose, Fields, Line, Row, Section, Texts, Tick, Ticks } from './parts.tsx';

const purposes = Object.entries(PURPOSES).map(([key, one]) => [key as Purpose, one.name] as const);
const colours = COLOURS.map(one => [one, one[0]?.toUpperCase() + one.slice(1)] as const);
const PLACE = { web: 'The online version', local: 'The program on a computer' } as const;

const About = ({ p: { doc, locked, set, icon } }: { p: BuilderPage }): VNode => (
  <Section title="The tool">
    <Fields>
      <Row label="Name" takes="third">
        <Line
          value={doc.name}
          label="Name"
          locked={locked}
          commit={name => {
            set({ name });
          }}
        />
      </Row>
      <Row label="Id" takes="third" hint="Lower case, with dashes. Its folder has this name.">
        <Line
          value={doc.tool}
          label="Id"
          locked={locked}
          commit={tool => {
            set({ tool });
          }}
        />
      </Row>
      <Row label="Version" takes="third">
        <Line
          value={doc.version}
          label="Version"
          locked={locked}
          commit={version => {
            set({ version });
          }}
        />
      </Row>
      <Row label="What it is for" hint="One sentence. A person and the agent find the tool by it.">
        <Line
          value={doc.about}
          label="What it is for"
          long
          locked={locked}
          commit={about => {
            set({ about });
          }}
        />
      </Row>
      <Row label="Icon" takes="half">
        <div class="tool-builder-icon">
          <button
            type="button"
            class="btn"
            disabled={locked}
            aria-label={`Choose an icon, now ${doc.icon}`}
            onClick={icon}
          >
            {ico(doc.icon, `c-${doc.colour}`)}
            {doc.icon}
          </button>
          <Choose
            value={doc.colour}
            among={colours}
            label="Colour of the icon"
            locked={locked}
            choose={colour => {
              set({ colour });
            }}
          />
        </div>
      </Row>
      <Row label="Listed under" takes="half">
        <Choose
          value={doc.purpose}
          among={purposes}
          label="Listed under"
          locked={locked}
          choose={purpose => {
            set({ purpose });
          }}
        />
      </Row>
      <Row label="Also found by">
        <Texts
          among={doc.keywords}
          label="the words it is found by"
          hint="Add a word"
          id="tool-builder-keywords"
          locked={locked}
          set={keywords => {
            set({ keywords });
          }}
        />
      </Row>
      <Row label="Runs in">
        <Ticks>
          {PLACES.map(place => (
            <Tick
              key={place}
              on={doc.runsOn.includes(place)}
              label={PLACE[place]}
              locked={locked || (doc.runsOn.length === 1 && doc.runsOn.includes(place))}
              set={on => {
                set({ runsOn: PLACES.filter(one => (one === place ? on : doc.runsOn.includes(one))) });
              }}
            />
          ))}
        </Ticks>
      </Row>
    </Fields>
  </Section>
);
const Kind = ({ p: { doc, locked, set } }: { p: BuilderPage }): VNode => (
  <Section title="What it is">
    <Cards
      value={doc.is}
      among={TOOL_IS.map(one => [one, ...IS[one]] as const)}
      label="What it is"
      locked={locked}
      choose={is => {
        set({ is });
      }}
    />
  </Section>
);
const OfFile = ({ p: { doc, locked, apply } }: { p: BuilderPage }): VNode => (
  <>
    <Row
      label="Its name ends in"
      takes="half"
      hint="As .recipe.yaml, or a whole name as Dockerfile. With .adp it is a document of Plicea's own."
    >
      <Line
        value={doc.applies.file ?? ''}
        label="Its name ends in"
        hint=".recipe.yaml"
        locked={locked}
        commit={file => {
          apply({ file });
        }}
      />
    </Row>
    <Row label="Or in" takes="half">
      <Texts
        among={doc.applies.also ?? []}
        label="the endings it may have too"
        hint="Add an ending"
        id="tool-builder-also"
        locked={locked}
        set={also => {
          apply({ also });
        }}
      />
    </Row>
    <Row label="And">
      <Ticks>
        <Tick
          on={!!doc.applies.adopts}
          label="A file that is there can be made an item of it"
          locked={locked}
          set={adopts => {
            apply({ adopts });
          }}
        />
        <Tick
          on={!!doc.applies.text}
          label="Its document is the text of the file as it is"
          locked={locked}
          set={text => {
            apply({ text });
          }}
        />
      </Ticks>
    </Row>
  </>
);
const OfFolder = ({ p: { doc, locked, apply } }: { p: BuilderPage }): VNode => (
  <>
    <Row label="Keeps its document in" hint="A file in the folder. Without one the folder is a level of its own.">
      <Texts
        among={doc.applies.holds ?? []}
        label="the files it keeps its document in"
        hint="recipes.yaml"
        id="tool-builder-holds"
        locked={locked}
        set={holds => {
          apply({ holds });
        }}
      />
    </Row>
    <Row label="And">
      <Ticks>
        <Tick
          on={!!doc.applies.holdsFiles}
          label="Files can be placed in it"
          locked={locked}
          set={holdsFiles => {
            apply({ holdsFiles });
          }}
        />
        <Tick
          on={!!doc.applies.holdsGroups}
          label="Folders and links can be placed in it"
          locked={locked}
          set={holdsGroups => {
            apply({ holdsGroups });
          }}
        />
      </Ticks>
    </Row>
  </>
);
const OfItems = ({ p: { doc, locked, apply, tools } }: { p: BuilderPage }): VNode => (
  <Row
    label="Is added to"
    hint="Each by its type: adp/structure-group is a folder, and git:repository a Git repository."
  >
    <Texts
      among={doc.applies.kinds ?? []}
      label="the kinds it is added to"
      hint="Add a kind"
      id="tool-builder-kinds"
      offered={[...new Set([...OFTEN, ...tools.filter(one => one.kind).map(one => `adp/${one.tool}`)])]}
      locked={locked}
      set={kinds => {
        apply({ kinds });
      }}
    />
  </Row>
);
const AppliesTo = ({ p }: { p: BuilderPage }): VNode => {
  const { to, everywhere } = p.doc.applies;
  return (
    <Section title="What it is applied to">
      <Cards
        value={to}
        among={APPLIES_TO.map(one => [one, ...TO[one]] as const)}
        label="What it is applied to"
        locked={p.locked}
        choose={one => {
          p.apply({ to: one });
        }}
      />
      <Fields>
        {to === 'file' ? <OfFile p={p} /> : null}
        {to === 'folder' ? <OfFolder p={p} /> : null}
        {to === 'items' ? <OfItems p={p} /> : null}
        {to === 'file' || to === 'folder' ? (
          <Row label="Where">
            <Tick
              on={!!everywhere}
              label="It can be added to every folder"
              locked={p.locked}
              set={on => {
                p.apply({ everywhere: on });
              }}
            />
          </Row>
        ) : null}
      </Fields>
    </Section>
  );
};
const Needs = ({ p }: { p: BuilderPage }): VNode => {
  const { doc, locked, shown, tools } = p;
  return (
    <Section
      title="Made with"
      about="The tools and libraries its code may call. Drag more from the Toolbox, or add one by its id."
    >
      <div class="tool-builder-needs">
        {doc.needs.map(({ tool, range, optional }) => {
          const known = tools.find(one => one.tool === tool);
          return (
            <button
              key={tool}
              type="button"
              class={'tool-builder-need' + (shown.picked === tool ? ' on' : '')}
              aria-pressed={shown.picked === tool}
              title={known?.about ?? 'Built in this project'}
              onClick={() => {
                shown.pick(tool);
              }}
            >
              <b>{tool}</b>
              <span>{range}</span>
              {optional ? <em>if it is there</em> : null}
            </button>
          );
        })}
      </div>
      {locked ? null : (
        <div class="tool-builder-add">
          <Texts
            among={[]}
            label="the tools it is made with"
            hint="Add a tool or a library"
            id="tool-builder-tools"
            offered={tools.map(one => one.tool).filter(one => !doc.needs.some(need => need.tool === one))}
            locked={locked}
            set={([tool = '']) => {
              p.need(tool);
            }}
          />
          <button type="button" class="btn" onClick={p.usual}>
            Add the Usual Ones
          </button>
        </div>
      )}
    </Section>
  );
};
const Reach = ({ p: { doc, locked, reach } }: { p: BuilderPage }): VNode => (
  <Section
    title="What it reaches"
    about="What its service needs beside the files of the project. It is refused all else."
  >
    <Fields>
      <Row label="Commands" takes="half">
        <Texts
          among={doc.reaches?.commands ?? []}
          label="the commands it runs"
          hint="Add a command, as git"
          id="tool-builder-commands"
          locked={locked}
          set={commands => {
            reach({ commands });
          }}
        />
      </Row>
      <Row label="Addresses" takes="half">
        <Texts
          among={doc.reaches?.hosts ?? []}
          label="the addresses it calls"
          hint="Add one, as api.example.org"
          id="tool-builder-hosts"
          locked={locked}
          set={hosts => {
            reach({ hosts });
          }}
        />
      </Row>
      <Row label="And">
        <Ticks>
          <Tick
            on={!!doc.reaches?.loopback}
            label="Programs on the same computer"
            locked={locked}
            set={loopback => {
              reach({ loopback });
            }}
          />
          <Tick
            on={!!doc.reaches?.anyHost}
            label="Any address a person gives it"
            locked={locked}
            set={anyHost => {
              reach({ anyHost });
            }}
          />
        </Ticks>
      </Row>
    </Fields>
  </Section>
);

export const Form = ({ p }: { p: BuilderPage }): VNode => (
  <div class="tool-builder-form">
    <About p={p} />
    <Kind p={p} />
    <AppliesTo p={p} />
    <Needs p={p} />
    <Reach p={p} />
  </div>
);
