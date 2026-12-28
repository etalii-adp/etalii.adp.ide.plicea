/* What the page of Switching plan works out: how it shows, what the Toolbox offers, and what the Properties say of a step. */
import type { VNode } from 'preact';
import { removes, toolBy, typed, type Shown, type Tool } from '../../../../../core/client/portal/tool/kit';
import { emptyDocument, type ToolDocument } from '../document';
import { addStep, removeStep, setStep } from '../model/edits';

export const viewWith = ({ View }: { View: (shown: Shown<ToolDocument>) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ToolDocument>({
      View,
      empty: emptyDocument,
      offers: [
        { title: 'Switching plan', entries: [{ id: 'step', label: 'Step', icon: 'checklist', colour: 'orange' }] },
      ],
      /* what the Toolbox adds; the id it answers is the step that is chosen then */
      add: doc => addStep(doc, 'New step').id,
      selection: {
        all: doc => doc.steps.map(one => one.id),
        remove: (doc, elements) => {
          elements.forEach(id => {
            removeStep(doc, id);
          });
        },
      },
      /* what the Properties show of the step that is chosen */
      sheet: (doc, element, { change, locked }) => {
        const step = doc.steps.find(one => one.id === element);
        return step
          ? {
              icon: 'checklist',
              title: step.name,
              subtitle: 'Step',
              groups: [
                [
                  'Step',
                  [
                    [
                      'Name',
                      typed(
                        step.name,
                        name =>
                          void change(now => {
                            setStep(now, step.id, { name });
                          }),
                        locked,
                      ),
                    ],
                    [
                      'Place',
                      typed(
                        step.place ?? '',
                        place =>
                          void change(now => {
                            setStep(now, step.id, { place });
                          }),
                        locked,
                      ),
                    ],
                    [
                      'About',
                      typed(
                        step.about ?? '',
                        about =>
                          void change(now => {
                            setStep(now, step.id, { about });
                          }),
                        locked,
                        true,
                      ),
                    ],
                  ],
                ],
                removes(
                  'step',
                  () =>
                    void change(now => {
                      removeStep(now, step.id);
                    }, ''),
                  locked,
                ),
              ],
            }
          : null;
      },
    }),
  );
