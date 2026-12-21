/* What each function of the Rust solution's agent statement tells the agent beside its name, description and parameters
   (src/core/platform/service/agent.ts, AgentFunctionMeta): its title, what calling it does, and when to use it; those of
   what its crates share are library-rust's. */
import type { AgentFunctionMeta } from '../../../../../../core/platform/service/agent';
import { workspaceMeta } from '../../../../../libraries/library-rust/0.0.1/public';

export const meta: Readonly<Record<string, AgentFunctionMeta>> = {
  add_member: {
    title: 'Add a crate to a Rust solution',
    effect: { does: 'adds' },
    when: 'Use it for a crate in a folder its members do not take yet; crates/* takes every folder in crates.',
    examples: [{ folder: 'crates/meter-readings' }],
  },
  remove_member: { title: 'Take a crate out of a Rust solution', effect: { does: 'removes' } },
  set_resolver: {
    title: 'Set the dependency resolver of a Rust solution',
    effect: { does: 'changes', repeatable: true },
    examples: [{ resolver: '3' }],
  },
  ...workspaceMeta,
};
