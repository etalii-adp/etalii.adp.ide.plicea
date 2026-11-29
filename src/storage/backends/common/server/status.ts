/* The calls of the Status store: what validation found, and starting things. */
import { create } from '@bufbuild/protobuf';
import { RunSchema, RunScope, RunState, Severity, Status } from '../../../gen/adp/storage/v1/status_pb';
import { newShortGuid } from '../../../ids';
import type { World } from './core';
import { itemOf, kindOf, tellStatus } from './project';

export function serveStatus(world: World): void {
  const { server } = world;

  server.on(Status.method.read, ref => world.project(ref.projectId).kept.status!);

  server.on(Status.method.validate, ref => {
    const state = world.project(ref.projectId);
    const found = state.kept.status!.problems;
    const count = (severity: Severity) => found.filter(problem => problem.severity === severity).length;
    /* the root is the solution itself, and an entity type is part of its model */
    const items = [...state.items.values()].filter(item => item.parentId && !kindOf(world, item).storedInside).length;
    return {
      message: `Validated ${items} items: ${count(Severity.ERROR)} errors, ${count(Severity.WARNING)} warnings, ${count(Severity.INFO)} notes`,
    };
  });

  server.on(Status.method.run, (request, call) => {
    const state = world.project(request.projectId);
    const status = state.kept.status!;
    const on = world.seed.environment;
    const start = (itemId: string, label: string, queued: boolean): void => {
      status.runs.unshift(
        create(RunSchema, {
          id: newShortGuid(),
          itemId,
          label,
          environment: on,
          state: queued ? RunState.QUEUED : RunState.RUNNING,
        }),
      );
      status.runs.length = Math.min(status.runs.length, 20);
    };
    let message: string;
    if (request.scope === RunScope.TEST_SUITES) {
      const suites = [...state.items.values()].filter(item => item.kind === 'testsuite');
      for (const suite of suites) start(suite.id, suite.name, true);
      message = `${suites.length} test suites queued on ${on}`;
    } else {
      const target = itemOf(state, request.itemId);
      const queued = kindOf(world, target).tool === 'check';
      start(target.id, target.name, queued);
      message =
        request.scope === RunScope.TARGET
          ? `${target.name} started`
          : `${target.name} ${queued ? 'queued' : 'started'} on ${on}`;
    }
    tellStatus(world, state, call);
    return { message };
  });
}
